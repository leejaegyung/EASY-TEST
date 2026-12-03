import sys
from datetime import datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule
from openpyxl.comments import Comment

OUT = sys.argv[1]
FONT = "Arial"
F = lambda **k: Font(name=FONT, size=k.pop("size", 10), **k)
HEAD_FILL = PatternFill("solid", fgColor="1F2937")
LABEL_FILL = PatternFill("solid", fgColor="E5E7EB")
INPUT_FILL = PatternFill("solid", fgColor="FFF9C4")
AUTO_FILL = PatternFill("solid", fgColor="F3F4F6")
thin = Side(style="thin", color="D1D5DB")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
WRAP = Alignment(wrap_text=True, vertical="top")

# ---------------- 코드값 (config) ----------------
TYPES = ["기능테스트", "요청사항", "버그"]
AREAS = [  # 초안: 실제 mail.gemiso.com 메뉴 구조에 맞게 수정
    "로그인·인증", "메일 목록", "메일 읽기", "메일 쓰기·발송", "첨부파일",
    "수신(SMTP 인바운드)", "IMAP·POP3", "검색", "메일함·폴더", "주소록",
    "스팸·필터", "환경설정", "관리자", "모바일·반응형", "성능·안정성", "기타",
]
RESULTS = ["미수행", "Pass", "Fail", "Blocked"]
STATUSES = ["등록", "확인", "진행", "검증대기", "종료", "보류", "반려"]
PRIORITIES = ["상", "중", "하"]
USERS = [("팀원1", "sjs"), ("팀원2", "kim"), ("팀원3", "lee")]
N_CFG = 50  # 각 목록 최대 행 수

# ---------------- 컬럼 정의 ----------------
# key, 한글명, 형식, 필수, 입력, 허용값/규칙, 설명, 예시, SQLite, 열너비
COLS = [
    ("id", "ID", "문자열", "필수", "직접(앱: 자동)", "YYYYMMDD-이니셜-4자리 hex", "고유 ID. 수정 금지. 여러 명이 동시에 등록해도 겹치지 않도록 순번 대신 사용", "20261203-sjs-4f2a", "TEXT PRIMARY KEY", 20),
    ("no", "번호", "정수", "선택", "직접(앱: 자동)", "1 이상", "화면 표시용 순번. 정렬·호칭용이며 참조 키로 쓰지 않음", "1", "INTEGER", 7),
    ("type", "유형", "목록", "필수", "드롭다운", ", ".join(TYPES), "항목 종류", "버그", "TEXT NOT NULL", 11),
    ("area", "기능 영역", "목록", "필수", "드롭다운", "config 시트 area 목록", "메일 서버 메뉴 기준 기능 분류 (초안)", "메일 쓰기·발송", "TEXT NOT NULL", 16),
    ("title", "제목", "문자열", "필수", "직접", "100자 이내 권장", "한 줄 요약", "첨부 25MB 초과 시 발송 실패 메시지 없음", "TEXT NOT NULL", 34),
    ("description", "내용·재현 절차", "긴 문자열", "필수", "직접", "줄바꿈 허용 (Alt+Enter)", "요청 내용 또는 1. 2. 3. 형식의 재현 절차", "1. 메일 쓰기\n2. 30MB 파일 첨부\n3. 보내기", "TEXT", 40),
    ("expected", "기대 결과", "긴 문자열", "조건부", "직접", "기능테스트·버그는 필수", "정상이라면 어떻게 되어야 하는지", "용량 초과 안내 후 발송 차단", "TEXT", 28),
    ("actual", "실제 결과", "긴 문자열", "조건부", "직접", "Fail·버그는 필수", "실제로 일어난 일", "로딩 표시만 계속되고 안내 없음", "TEXT", 28),
    ("env", "테스트 환경", "문자열", "선택", "직접", "OS / 브라우저·클라이언트 버전", "재현 환경", "Win11 / Chrome 131", "TEXT", 20),
    ("build", "대상 빌드", "문자열", "선택", "직접(앱: Git 태그·커밋 선택)", "태그 또는 커밋 해시 7자리", "테스트·발견한 빌드", "v0.9.2", "TEXT", 12),
    ("result", "테스트 결과", "목록", "조건부", "드롭다운", ", ".join(RESULTS), "기능테스트만 입력. runs 시트의 가장 최근 실행 결과와 같게 유지 (앱: 자동). 요청사항·버그는 비움", "Fail", "TEXT", 11),
    ("status", "상태", "목록", "필수", "드롭다운", " → ".join(STATUSES[:5]) + " / 보류 / 반려", "처리 단계. 신규는 '등록'", "진행", "TEXT NOT NULL DEFAULT '등록'", 10),
    ("priority", "우선순위", "목록", "필수", "드롭다운", ", ".join(PRIORITIES), "처리 우선순위", "상", "TEXT NOT NULL DEFAULT '중'", 9),
    ("reporter", "요청자", "목록", "필수", "드롭다운", "config 시트 users 목록", "등록한 사람", "팀원1", "TEXT NOT NULL", 10),
    ("assignee", "담당자", "목록", "선택", "드롭다운", "config 시트 users 목록", "처리할 사람. '확인' 단계에서 지정", "팀원2", "TEXT", 10),
    ("attachments", "첨부", "문자열", "선택", "직접(앱: Drive 업로드 후 자동)", "Drive 링크, 여러 개는 줄바꿈 구분", "스크린샷·.eml·로그. 파일은 Drive 첨부/{id}/ 폴더에 저장", "https://drive.google.com/…", "TEXT (JSON 배열)", 26),
    ("created_at", "등록일시", "일시", "필수", "직접(앱: 자동)", "yyyy-mm-dd hh:mm", "등록 시각. 이후 변경하지 않음", "2026-12-03 10:30", "TEXT (ISO 8601)", 17),
    ("updated_at", "수정일시", "일시", "필수", "직접(앱: 자동)", "yyyy-mm-dd hh:mm", "마지막 수정 시각. 동시 편집 충돌 판정 기준", "2026-12-03 14:05", "TEXT (ISO 8601)", 17),
]
COMMENT_COLS = [
    ("comment_id", "코멘트 ID", "id와 같은 규칙", 20),
    ("item_id", "항목 ID", "items 시트 id", 20),
    ("author", "작성자", "users 목록", 10),
    ("created_at", "작성일시", "yyyy-mm-dd hh:mm", 17),
    ("content", "내용", "", 60),
]
RUN_COLS = [
    ("run_id", "실행 ID", "id와 같은 규칙 (README ID 생성기)", 20),
    ("item_id", "항목 ID", "items 시트 id (기능테스트 항목)", 20),
    ("build", "빌드", "태그 또는 커밋 해시 7자리", 12),
    ("result", "결과", "Pass / Fail / Blocked", 10),
    ("env", "테스트 환경", "OS / 브라우저·클라이언트", 20),
    ("tester", "테스트한 사람", "users 목록", 12),
    ("executed_at", "실행일시", "yyyy-mm-dd hh:mm", 17),
    ("note", "메모", "Fail 사유, 연결한 버그 ID 등", 50),
]

wb = Workbook()

# ===== README =====
rd = wb.active
rd.title = "README"
rd.column_dimensions["A"].width = 22
rd.column_dimensions["B"].width = 90
rows = [
    ("메일서버 테스트·요청사항 관리 템플릿", None, "title"),
    ("대상", "mail.gemiso.com (개발 중인 메일 서버 / 웹메일)", None),
    ("버전", "템플릿 v1.1 (2026-12-03, runs 시트 추가)", None),
    (None, None, None),
    ("시트 구성", None, "h"),
    ("items", "테스트·요청 항목. 1행 = 필드 키(앱·API가 읽음, 수정 금지), 2행 = 한글 이름, 3행부터 데이터", None),
    ("comments", "항목별 코멘트 이력 (item_id로 연결)", None),
    ("runs", "기능테스트 실행 이력. 빌드마다 한 줄씩 추가 (덮어쓰지 않음). items.result에는 가장 최근 결과를 적음", None),
    ("config", "드롭다운 목록 값: 유형·기능 영역·결과·상태·우선순위·사용자. 값 추가는 여기서", None),
    ("columns", "컬럼 정의서. 2단계 앱 DB 스키마의 기준", None),
    (None, None, None),
    ("입력 규칙", None, "h"),
    ("노란 칸", "직접 입력하는 칸 (items 3행 아래 전체, config 목록 빈 칸)", "input"),
    ("회색 칸", "제목·헤더. 수정하지 않음", "label"),
    ("예시 행", "items·comments·runs 3행은 형식 예시. 실제 사용 시작 전에 삭제", None),
    ("1행 필드 키", "열 이름(영문 키)을 바꾸거나 열 순서를 바꾸면 2·3단계 앱 연동이 깨짐. 열 추가는 맨 오른쪽에만", None),
    ("행 삭제 금지", "잘못 등록한 항목은 삭제하지 말고 status를 '반려'로 변경", None),
    ("수정 시", "내용을 바꾸면 updated_at도 함께 갱신 (앱 사용 후에는 자동)", None),
    (None, None, None),
    ("상태 흐름", None, "h"),
    ("기본 흐름", "등록 → 확인 → 진행 → 검증대기 → 종료", None),
    ("등록", "새로 들어온 항목. 아직 아무도 보지 않음", None),
    ("확인", "내용 확인 완료, 담당자(assignee) 지정", None),
    ("진행", "담당자가 처리 중", None),
    ("검증대기", "처리 완료, 요청자가 재테스트해서 확인할 차례", None),
    ("종료", "요청자 확인 완료", None),
    ("보류", "지금은 하지 않음 (사유를 코멘트로)", None),
    ("반려", "중복·재현 불가·대상 아님 (사유를 코멘트로)", None),
    (None, None, None),
    ("테스트 결과 (result)", None, "h"),
    ("미수행", "아직 실행하지 않은 테스트 항목", None),
    ("Pass / Fail", "기대 결과와 일치 / 불일치. Fail이면 actual 필수, 필요하면 별도 '버그' 항목 등록", None),
    ("Blocked", "다른 문제 때문에 테스트 자체를 진행할 수 없음", None),
    (None, None, None),
    ("ID 생성기", None, "h"),
    ("이니셜 입력", "sjs", "input_cell"),
    ("생성된 ID", "__IDFORMULA__", "formula"),
    ("사용법", "위 칸에 본인 이니셜을 넣고, 생성된 ID를 복사해 items의 id 칸에 '값만 붙여넣기' (Ctrl+Shift+V). 시트를 열 때마다 새 값으로 바뀜", None),
]
ini_row = next(i for i, r in enumerate(rows, start=1) if r[2] == "input_cell")
rows = [(a, f'=TEXT(TODAY(),"yyyymmdd")&"-"&LOWER(B{ini_row})&"-"&LOWER(DEC2HEX(RANDBETWEEN(0,65535),4))' if b == "__IDFORMULA__" else b, k) for a, b, k in rows]
for i, (a, b, kind) in enumerate(rows, start=1):
    ca, cb = rd.cell(i, 1, a), rd.cell(i, 2, b)
    ca.font, cb.font = F(bold=True), F()
    cb.alignment = Alignment(wrap_text=True, vertical="top")
    ca.alignment = Alignment(vertical="top")
    if kind == "title":
        ca.font = F(bold=True, size=14)
    elif kind == "h":
        ca.font = F(bold=True, size=11, color="FFFFFF")
        ca.fill = cb.fill = HEAD_FILL
    elif kind == "input":
        ca.fill = INPUT_FILL
    elif kind == "label":
        ca.fill = LABEL_FILL
    elif kind == "input_cell":
        cb.fill = INPUT_FILL
    elif kind == "formula":
        cb.font = F(bold=True)
assert rd.cell(ini_row + 1, 1).value == "생성된 ID"

# ===== items =====
ws = wb.create_sheet("items")
for c, col in enumerate(COLS, start=1):
    key, label, *_ , width = col
    k = ws.cell(1, c, key); l = ws.cell(2, c, label)
    k.font = F(bold=True, color="FFFFFF"); k.fill = HEAD_FILL
    l.font = F(bold=True); l.fill = LABEL_FILL
    for cell in (k, l):
        cell.border = BORDER
        cell.alignment = Alignment(vertical="center")
    l.comment = Comment(f"{col[6]}\n허용값: {col[5]}\n필수: {col[3]}", "template")
    ws.column_dimensions[k.column_letter].width = width
ws.freeze_panes = "F3"  # id~area 고정
ws.row_dimensions[1].height = 18

example = {c[0]: c[7] for c in COLS}
example["no"] = 1
example["created_at"] = datetime(2026, 12, 3, 10, 30)
example["updated_at"] = datetime(2026, 12, 3, 14, 5)
example["attachments"] = None
example["reporter"], example["assignee"] = USERS[0][0], USERS[1][0]
MAX_ROW = 2000
keys = [c[0] for c in COLS]
col_of = {k: ws.cell(1, i + 1).column_letter for i, k in enumerate(keys)}
for c, key in enumerate(keys, start=1):
    cell = ws.cell(3, c, example[key])
    cell.font = F(italic=True, color="6B7280")
    cell.alignment = WRAP
    cell.border = BORDER
for r in range(4, 204):  # 노란 입력 영역 표시 (200행)
    for c in range(1, len(keys) + 1):
        ws.cell(r, c).fill = INPUT_FILL
        ws.cell(r, c).font = F()
        ws.cell(r, c).alignment = WRAP
for r in range(3, MAX_ROW + 1):
    for k in ("created_at", "updated_at"):
        ws[f"{col_of[k]}{r}"].number_format = "yyyy-mm-dd hh:mm"
ws.auto_filter.ref = f"A2:{ws.cell(2, len(keys)).column_letter}{MAX_ROW}"

# ===== comments =====
cs = wb.create_sheet("comments")
for c, (key, label, note, width) in enumerate(COMMENT_COLS, start=1):
    k = cs.cell(1, c, key); l = cs.cell(2, c, label)
    k.font = F(bold=True, color="FFFFFF"); k.fill = HEAD_FILL
    l.font = F(bold=True); l.fill = LABEL_FILL
    k.border = l.border = BORDER
    if note:
        l.comment = Comment(note, "template")
    cs.column_dimensions[k.column_letter].width = width
cs.freeze_panes = "A3"
ex = ["20261203-kim-a71c", example["id"], USERS[1][0], datetime(2026, 12, 3, 14, 5), "재현 확인. 업로드 용량 검사가 서버에서만 되고 있음, 클라이언트 사전 검사 추가 예정"]
for c, v in enumerate(ex, start=1):
    cell = cs.cell(3, c, v); cell.font = F(italic=True, color="6B7280"); cell.alignment = WRAP; cell.border = BORDER
for r in range(4, 204):
    for c in range(1, 6):
        cs.cell(r, c).fill = INPUT_FILL; cs.cell(r, c).font = F(); cs.cell(r, c).alignment = WRAP
for r in range(3, MAX_ROW + 1):
    cs[f"D{r}"].number_format = "yyyy-mm-dd hh:mm"

# ===== runs (빌드별 테스트 실행 이력) =====
rs = wb.create_sheet("runs")
for c, (key, label, note, width) in enumerate(RUN_COLS, start=1):
    k = rs.cell(1, c, key); l = rs.cell(2, c, label)
    k.font = F(bold=True, color="FFFFFF"); k.fill = HEAD_FILL
    l.font = F(bold=True); l.fill = LABEL_FILL
    k.border = l.border = BORDER
    if note:
        l.comment = Comment(note, "template")
    rs.column_dimensions[k.column_letter].width = width
rs.freeze_panes = "A3"
ex = ["20261203-sjs-b20e", example["id"], "v0.9.2", "Fail", "Win11 / Chrome 131", USERS[0][0],
      datetime(2026, 12, 3, 10, 25), "용량 초과 안내 없음 → 버그 항목으로 등록"]
for c, v in enumerate(ex, start=1):
    cell = rs.cell(3, c, v); cell.font = F(italic=True, color="6B7280"); cell.alignment = WRAP; cell.border = BORDER
for r in range(4, 204):
    for c in range(1, len(RUN_COLS) + 1):
        rs.cell(r, c).fill = INPUT_FILL; rs.cell(r, c).font = F(); rs.cell(r, c).alignment = WRAP
for r in range(3, MAX_ROW + 1):
    rs[f"G{r}"].number_format = "yyyy-mm-dd hh:mm"

# ===== config =====
cf = wb.create_sheet("config")
lists = [("type", "유형", TYPES), ("area", "기능 영역 (초안)", AREAS), ("result", "테스트 결과", RESULTS),
         ("status", "상태", STATUSES), ("priority", "우선순위", PRIORITIES),
         ("users", "사용자 이름", [u[0] for u in USERS]), ("initials", "ID 이니셜", [u[1] for u in USERS])]
cfg_col = {}
for c, (key, label, vals) in enumerate(lists, start=1):
    k = cf.cell(1, c, key); l = cf.cell(2, c, label)
    k.font = F(bold=True, color="FFFFFF"); k.fill = HEAD_FILL
    l.font = F(bold=True); l.fill = LABEL_FILL
    cf.column_dimensions[k.column_letter].width = 18
    cfg_col[key] = k.column_letter
    for r in range(3, 3 + N_CFG):
        cell = cf.cell(r, c)
        cell.font = F(); cell.border = BORDER
        if r - 3 < len(vals):
            cell.value = vals[r - 3]
        elif key in ("area", "users", "initials"):
            cell.fill = INPUT_FILL
cf.freeze_panes = "A3"
cf.cell(1, 9, "안내").font = F(bold=True)
cf.cell(2, 9, "area·users·initials는 노란 칸에 이어서 추가. 중간에 빈 칸 두지 않기. "
              "type·result·status·priority는 앱 로직과 연결되므로 바꾸기 전에 협의. "
              "사용자 이름은 예시 값이므로 실제 팀원으로 교체").alignment = WRAP
cf.cell(2, 9).font = F()
cf.column_dimensions["I"].width = 60
cf.row_dimensions[2].height = 60

# ===== 드롭다운 =====
dv_map = {"type": "type", "area": "area", "result": "result", "status": "status",
          "priority": "priority", "reporter": "users", "assignee": "users"}
for item_key, cfg_key in dv_map.items():
    L = cfg_col[cfg_key]
    dv = DataValidation(type="list", formula1=f"=config!${L}$3:${L}${2 + N_CFG}", allow_blank=True,
                        showErrorMessage=True, errorTitle="목록 외 값", error="config 시트 목록에 있는 값만 입력할 수 있습니다.")
    ws.add_data_validation(dv)
    dv.add(f"{col_of[item_key]}3:{col_of[item_key]}{MAX_ROW}")
dv = DataValidation(type="list", formula1=f"=config!${cfg_col['users']}$3:${cfg_col['users']}${2 + N_CFG}", allow_blank=True)
cs.add_data_validation(dv); dv.add(f"C3:C{MAX_ROW}")
assert RESULTS[0] == "미수행"  # runs 결과에서는 '미수행' 제외 (config 3행)
for col_letter, cfg_key, first in (("D", "result", 4), ("F", "users", 3)):
    L = cfg_col[cfg_key]
    dv = DataValidation(type="list", formula1=f"=config!${L}${first}:${L}${2 + N_CFG}", allow_blank=True,
                        showErrorMessage=True, errorTitle="목록 외 값", error="config 시트 목록에 있는 값만 입력할 수 있습니다.")
    rs.add_data_validation(dv); dv.add(f"{col_letter}3:{col_letter}{MAX_ROW}")
for value, color in (("Pass", "15803D"), ("Fail", "DC2626"), ("Blocked", "D97706")):
    rs.conditional_formatting.add(f"D3:D{MAX_ROW}", FormulaRule(
        formula=[f'$D3="{value}"'], font=Font(name=FONT, color=color, bold=True)))

# ===== 조건부 서식 =====
def cf_rule(col_key, value, color, bold=False):
    L = col_of[col_key]
    ws.conditional_formatting.add(f"{L}3:{L}{MAX_ROW}", FormulaRule(
        formula=[f'${L}3="{value}"'], font=Font(name=FONT, color=color, bold=bold)))
cf_rule("result", "Pass", "15803D", True)
cf_rule("result", "Fail", "DC2626", True)
cf_rule("result", "Blocked", "D97706", True)
cf_rule("priority", "상", "DC2626", True)
L_st = col_of["status"]
ws.conditional_formatting.add(f"A3:{ws.cell(1, len(keys)).column_letter}{MAX_ROW}", FormulaRule(
    formula=[f'OR(${L_st}3="종료",${L_st}3="반려")'], font=Font(name=FONT, color="9CA3AF")))

# ===== columns (컬럼 정의서) =====
cd = wb.create_sheet("columns")
hdr = ["순서", "필드 키", "한글명", "데이터 형식", "필수", "입력 방식 (1단계 / 앱)", "허용값·규칙", "설명", "예시", "SQLite 타입 (2단계)"]
widths = [6, 13, 13, 10, 7, 24, 34, 44, 28, 26]
for c, (h, w) in enumerate(zip(hdr, widths), start=1):
    cell = cd.cell(1, c, h); cell.font = F(bold=True, color="FFFFFF"); cell.fill = HEAD_FILL; cell.border = BORDER
    cd.column_dimensions[cell.column_letter].width = w
for r, col in enumerate(COLS, start=2):
    vals = [r - 1, col[0], col[1], col[2], col[3], col[4], col[5], col[6], col[7], col[8]]
    for c, v in enumerate(vals, start=1):
        cell = cd.cell(r, c, v); cell.font = F(bold=(c == 2)); cell.alignment = WRAP; cell.border = BORDER
start = len(COLS) + 3
cd.cell(start, 1, "comments 시트").font = F(bold=True, size=11)
sub = [("comment_id", "코멘트 ID", "문자열", "필수", "id와 같은 규칙", "TEXT PRIMARY KEY"),
       ("item_id", "항목 ID", "문자열", "필수", "items.id 참조", "TEXT NOT NULL REFERENCES items(id)"),
       ("author", "작성자", "목록", "필수", "users 목록", "TEXT NOT NULL"),
       ("created_at", "작성일시", "일시", "필수", "yyyy-mm-dd hh:mm", "TEXT (ISO 8601)"),
       ("content", "내용", "긴 문자열", "필수", "", "TEXT NOT NULL")]
for i, s in enumerate(sub, start=1):
    vals = [i, s[0], s[1], s[2], s[3], None, s[4], None, None, s[5]]
    for c, v in enumerate(vals, start=1):
        cell = cd.cell(start + i, c, v); cell.font = F(bold=(c == 2)); cell.alignment = WRAP; cell.border = BORDER
start2 = start + len(sub) + 2
cd.cell(start2, 1, "runs 시트").font = F(bold=True, size=11)
sub2 = [("run_id", "실행 ID", "문자열", "필수", "id와 같은 규칙", "TEXT PRIMARY KEY"),
        ("item_id", "항목 ID", "문자열", "필수", "items.id 참조 (type=기능테스트)", "TEXT NOT NULL REFERENCES items(id)"),
        ("build", "빌드", "문자열", "필수", "태그 또는 커밋 해시 7자리", "TEXT NOT NULL"),
        ("result", "결과", "목록", "필수", "Pass, Fail, Blocked", "TEXT NOT NULL"),
        ("env", "테스트 환경", "문자열", "선택", "OS / 브라우저·클라이언트", "TEXT"),
        ("tester", "테스트한 사람", "목록", "필수", "users 목록", "TEXT NOT NULL"),
        ("executed_at", "실행일시", "일시", "필수", "yyyy-mm-dd hh:mm", "TEXT (ISO 8601)"),
        ("note", "메모", "긴 문자열", "선택", "Fail 사유, 연결한 버그 ID 등", "TEXT")]
for i, s in enumerate(sub2, start=1):
    vals = [i, s[0], s[1], s[2], s[3], None, s[4], None, None, s[5]]
    for c, v in enumerate(vals, start=1):
        cell = cd.cell(start2 + i, c, v); cell.font = F(bold=(c == 2)); cell.alignment = WRAP; cell.border = BORDER
n = start2 + len(sub2) + 2
notes = [
    "참고",
    "· '조건부' 필수: expected는 type이 기능테스트·버그일 때, actual은 result가 Fail이거나 type이 버그일 때 필수",
    "· 일시는 시트에서는 날짜 서식, 앱 DB와 Sheets API 연동 시에는 ISO 8601 문자열(2026-12-03T10:30:00+09:00)로 저장",
    "· 이 열 구성이 2단계 SQLite 스키마와 3단계 Google Sheets 탭(items / comments / runs / config)의 기준. 변경은 이 시트를 먼저 고친 뒤 반영",
]
for i, t in enumerate(notes):
    cd.cell(n + i, 1, t).font = F(bold=(i == 0))
cd.freeze_panes = "C2"

wb.active = 0
wb.save(OUT)
print("saved", OUT)
