package httpapi

import (
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"campusclaw-plus/internal/domain"
)

var assignmentResourceID = regexp.MustCompile(`^[0-9a-f]{32}$`)

func assignmentRoute(parts []string) bool {
	if len(parts) < 2 || parts[0] != "api" {
		return false
	}
	switch parts[1] {
	case "mistakes":
		return len(parts) == 2
	case "assignments":
		return len(parts) == 2 || len(parts) == 3 || (len(parts) == 4 && (parts[3] == "publish" || parts[3] == "submissions"))
	case "submissions":
		return len(parts) == 3 || (len(parts) == 4 && (parts[3] == "review" || parts[3] == "comments" || parts[3] == "comment-draft")) ||
			(len(parts) == 6 && parts[3] == "questions" && (parts[5] == "correction" || parts[5] == "confirm" || parts[5] == "hint" || parts[5] == "return"))
	default:
		return false
	}
}

func assignmentList(r *http.Request, mistakes bool) (domain.MistakeFilter, error) {
	f := domain.MistakeFilter{Page: domain.Page{Limit: 20}}
	values, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil {
		return f, domain.ErrInvalid
	}
	for key, v := range values {
		if len(v) != 1 {
			return f, domain.ErrInvalid
		}
		switch key {
		case "limit", "offset":
			n, err := strconv.Atoi(v[0])
			if err != nil || (key == "limit" && (n < 1 || n > 100)) || (key == "offset" && (n < 0 || n > 100000)) {
				return f, domain.ErrInvalid
			}
			if key == "limit" {
				f.Limit = n
			} else {
				f.Offset = n
			}
		case "assignment_id":
			if !mistakes || !assignmentResourceID.MatchString(v[0]) {
				return f, domain.ErrInvalid
			}
			f.AssignmentID = v[0]
		case "reason":
			if !mistakes || strings.TrimSpace(v[0]) == "" || !utf8.ValidString(v[0]) || utf8.RuneCountInString(v[0]) > 200 {
				return f, domain.ErrInvalid
			}
			f.Reason = strings.TrimSpace(v[0])
		case "status":
			if !mistakes || (v[0] != "pending" && v[0] != "submitted" && v[0] != "confirmed" && v[0] != "returned" && v[0] != "returned_once" && v[0] != "returned_again") {
				return f, domain.ErrInvalid
			}
			f.Status = v[0]
		default:
			return f, domain.ErrInvalid
		}
	}
	return f, nil
}

func (p *Platform) assignment(w http.ResponseWriter, r *http.Request, u domain.Identity, event domain.Audit, parts []string) (any, error) {
	ctx := r.Context()
	s := p.Assignments
	if len(parts) == 3 && parts[1] == "assignments" && parts[2] == "worklist" {
		if r.Method != http.MethodGet {
			return nil, domain.ErrInvalid
		}
		filters, err := assignmentList(r, false)
		if err != nil {
			return nil, err
		}
		return s.Store.Worklist(ctx, u, filters.Page)
	}
	if len(parts) >= 3 && !assignmentResourceID.MatchString(parts[2]) {
		return nil, domain.ErrNotFound
	}
	list := len(parts) == 2 || (parts[1] == "assignments" && len(parts) == 4 && parts[3] == "submissions")
	if r.URL.RawQuery != "" && (!list || r.Method != http.MethodGet) {
		return nil, domain.ErrInvalid
	}
	switch parts[1] {
	case "mistakes":
		if r.Method == http.MethodGet {
			f, err := assignmentList(r, true)
			if err != nil {
				return nil, err
			}
			return s.Store.Mistakes(ctx, u, f)
		}
	case "assignments":
		switch {
		case len(parts) == 2 && r.Method == http.MethodGet:
			f, err := assignmentList(r, false)
			if err != nil {
				return nil, err
			}
			return s.Store.Assignments(ctx, u, f.Page)
		case len(parts) == 2 && r.Method == http.MethodPost:
			var draft domain.AssignmentDraft
			if err := decode(w, r, &draft, 512<<10); err != nil {
				return nil, err
			}
			return s.Create(ctx, u, draft, event)
		case len(parts) == 3 && r.Method == http.MethodGet:
			return s.Store.Assignment(ctx, u, parts[2])
		case len(parts) == 4 && parts[3] == "publish" && r.Method == http.MethodPost:
			return s.Publish(ctx, u, parts[2], event)
		case len(parts) == 4 && parts[3] == "submissions" && r.Method == http.MethodGet:
			f, err := assignmentList(r, false)
			if err != nil {
				return nil, err
			}
			return s.Store.Submissions(ctx, u, parts[2], f.Page)
		case len(parts) == 4 && parts[3] == "submissions" && r.Method == http.MethodPost:
			var body struct{ Answers []string }
			if err := decode(w, r, &body, 512<<10); err != nil {
				return nil, err
			}
			return s.Submit(ctx, u, parts[2], body.Answers, event)
		}
	case "submissions":
		return p.submissionAction(w, r, u, event, parts)
	}
	return nil, domain.ErrInvalid
}

func (p *Platform) submissionAction(w http.ResponseWriter, r *http.Request, u domain.Identity, event domain.Audit, parts []string) (any, error) {
	ctx := r.Context()
	s, id := p.Assignments, parts[2]
	switch {
	case len(parts) == 3 && r.Method == http.MethodGet:
		return s.Store.Submission(ctx, u, id)
	case len(parts) == 4 && parts[3] == "comment-draft" && r.Method == http.MethodPost:
		if r.ContentLength != 0 {
			return nil, domain.ErrInvalid
		}
		return p.AssignmentComments.Generate(ctx, u, id)
	case len(parts) == 4 && parts[3] == "comments" && r.Method == http.MethodPost:
		var body struct {
			Revision *int     `json:"revision"`
			Comments []string `json:"comments"`
		}
		if err := decode(w, r, &body, 32768); err != nil {
			return nil, err
		}
		if body.Revision == nil {
			return nil, domain.ErrInvalid
		}
		revision, err := s.PublishComments(ctx, u, id, *body.Revision, body.Comments, event)
		return map[string]int{"revision": revision}, err
	case len(parts) == 4 && parts[3] == "review" && r.Method == http.MethodPost:
		var body struct {
			Marks []struct {
				domain.Mark
				Score *int `json:"score"`
			} `json:"marks"`
			TeacherComments []string `json:"teacher_comments"`
		}
		if err := decode(w, r, &body, 512<<10); err != nil {
			return nil, err
		}
		marks := make([]domain.Mark, 0, len(body.Marks))
		for _, item := range body.Marks {
			if item.Score == nil {
				return nil, domain.ErrInvalid
			}
			item.Mark.Score = *item.Score
			marks = append(marks, item.Mark)
		}
		return map[string]bool{"published": true}, s.Review(ctx, u, id, marks, body.TeacherComments, event)
	case len(parts) == 6 && r.Method == http.MethodPost:
		n, err := strconv.Atoi(parts[4])
		if err != nil || strconv.Itoa(n) != parts[4] {
			return nil, domain.ErrInvalid
		}
		if parts[5] == "hint" {
			if r.ContentLength != 0 {
				return nil, domain.ErrInvalid
			}
			return p.CorrectionHints.Generate(ctx, u, id, n)
		}
		switch parts[5] {
		case "confirm":
			body := struct {
				Round int `json:"round"`
			}{Round: 1}
			if r.ContentLength != 0 {
				if err := decode(w, r, &body, 1024); err != nil {
					return nil, err
				}
			}
			return map[string]bool{"confirmed": true}, s.Confirm(ctx, u, id, n, body.Round, event)
		case "return":
			var body struct {
				Round  int    `json:"round"`
				Reason string `json:"reason"`
			}
			if err := decode(w, r, &body, 4096); err != nil {
				return nil, err
			}
			return map[string]bool{"returned": true}, s.Return(ctx, u, id, n, body.Round, body.Reason, event)
		case "correction":
			body := struct {
				Round  int    `json:"round"`
				Answer string `json:"answer"`
			}{Round: 1}
			if err := decode(w, r, &body, 32768); err != nil {
				return nil, err
			}
			outcome, err := s.Correct(ctx, u, id, n, body.Round, body.Answer, event)
			return struct {
				Submitted bool                     `json:"submitted"`
				Outcome   domain.CorrectionOutcome `json:"outcome"`
			}{Submitted: err == nil, Outcome: outcome}, err
		}
	}
	return nil, domain.ErrInvalid
}
