import json,urllib.request


def check_teaching_counts(spec):
    def response_data(path):
        schema = spec["paths"][path]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
        return schema["properties"]["data"]["properties"]

    def nonnegative_integer(field):
        assert field["type"] == "integer" and field["minimum"] == 0

    mistake_counts = response_data("/api/mistakes")["counts"]
    assert set(mistake_counts["required"]) == {
        "all", "pending", "submitted", "returned_once", "returned_again", "confirmed",
    }
    for field in mistake_counts["properties"].values():
        nonnegative_integer(field)
    worklist = response_data("/api/assignments/worklist")
    for queue in ("to_review", "to_confirm", "to_submit"):
        nonnegative_integer(worklist[queue + "_question_total"])
        item = worklist[queue]["items"]
        assert "question_count" in item["required"]
        nonnegative_integer(item["properties"]["question_count"])


def run(a):
 with urllib.request.urlopen(a.base+'/openapi.json') as r:spec=json.load(r)
 check_teaching_counts(spec)
 count=0
 for path,methods in spec['paths'].items():
  for method,op in methods.items():
   if op.get('security'):
    a.request(method.upper(),path.replace('{id}','0'*32).replace('{number}','1'),body={} if method.upper() in ['POST','PUT'] else None,status=401);count+=1
 assert count>=25
 with urllib.request.urlopen(a.base+'/swagger/') as r:page=r.read().decode();assert 'SwaggerUIBundle' in page and 'persistAuthorization:false' in page and 'cdn.' not in page
