"""Erzeugt bls.json aus dem Bundeslebensmittelschlüssel 4.0 (CC BY 4.0, Max Rubner-Institut).
Aufruf: python tools/build-bls.py BLS_4_0_2025_DE.zip   (Quelle: https://www.blsdb.de/download)
Bearbeitung: nur Name, kcal, Eiweiß, Kohlenhydrate, Fett je 100 g; gerundet; Spuren = 0; Zusatzstoffe (E-Nummern) ausgelassen."""
import io, json, re, sys, zipfile
import openpyxl

z = zipfile.ZipFile(sys.argv[1])
name = next(n for n in z.namelist() if 'Daten' in n and n.endswith('.xlsx'))
rows = openpyxl.load_workbook(io.BytesIO(z.read(name)), read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)
head = [str(h or '') for h in next(rows)]
col = [next(i for i, h in enumerate(head) if h.startswith(k + ' ') and '[' in h) for k in ('ENERCC', 'PROT625', 'CHO', 'FAT')]
def num(v):
    if isinstance(v, (int, float)): return round(v, 1)
    return 0 if v and (str(v) == 'TR' or '<LO' in str(v)) else None
def short(v): return int(v) if v == int(v) else v
out = []
for r in rows:
    if not r[0] or '(E ' in r[1]: continue
    vals = [num(r[i]) for i in col]
    if None in vals: continue
    n = ' '.join(r[1].split())
    # N = alkoholfreie Getränke, P = alkoholische: Mengen in ml, außer Pulver
    first = re.split(r',| \(| mit | aus | für ', n.lower())[0]
    drink = r[0][0] in 'NP' or re.search(r'(saft|nektar|drink|schorle|limonade|smoothie)( |$)|^(kuh)?milch |^(butter|kakao)?milch( |$)|^trinkjoghurt|^kefir', first)
    ml = 1 if drink and not re.search('pulver|getrocknet|konzentrat|sirup', n.lower()) else 0
    out.append([n, round(vals[0]), *map(short, vals[1:]), *([1] if ml else [])])
json.dump(out, open('bls.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'Lebensmittel')
