"""Build the reviewed FC27 base club facts from frozen, independently hashed sources.

Usage: pip install beautifulsoup4 lxml
       python scripts/build-fc27-club-game-data.py TEAMS_EXPORT BUDGET_HTML OUTPUT
The teams export is a read-only JSON of `teams` and `starratingboundaries`
from eafc-db-kit's FC27 template database. Never infer budgets from clubworth.
"""
import hashlib
import json
import re
import sys
from pathlib import Path
from bs4 import BeautifulSoup

assert len(sys.argv) == 4, 'expected teams JSON, captured budget HTML, output JSON'
teams_path, budget_path, output_path = map(Path, sys.argv[1:])
assert hashlib.sha256(teams_path.read_bytes()).hexdigest() == '00c70c0a4dd7526110493b376de84cbcbbc3619aef25147a0926cae6d0ebbcdf'
assert hashlib.sha256(budget_path.read_bytes()).hexdigest() == 'faeb91863553cf29efc0660f015f8318b83c521f68dd6f4fe4cf3b324e2af330'
teams_data = json.loads(teams_path.read_text())
teams = teams_data['teams']
bounds = teams_data['bounds']
source = BeautifulSoup(budget_path.read_text(), 'lxml')
budgets = {cell.find_previous_sibling('td').get_text(' ', strip=True): cell['data-eur-current']
           for cell in source.select('td.fc27-budget[data-eur-current]')}
assert len(budgets) == 674

# Each alias was checked against the team's EA ID, gender and the source name.
aliases = {
 'Tottenham':18, 'Bournemouth':1943, 'West Ham':19, 'Wolverhampton':110,
 'Bayern Munich':21, 'Bayer Leverkusen':32, '1899 Hoffenheim':10029,
 'SC Paderborn':10030, 'Borussia Mönchengladbach':23, 'Union Berlin':1831,
 'Mainz 05':169, 'Schalke 04':34, 'St. Pauli':110329, 'Darmstadt 98':110502,
 'Greuther Fürth':165, 'Wehen Wiesbaden':492, 'FC Viktoria Köln':110645,
 'TSG Hoffenheim II':110685, 'Sonnenhof Großaspach':111379,
 'Twente':1908, 'Groningen':1915, 'NEC Nijmegen':1910,
 'Atlético Madrid':240, 'Villareal':483, 'Athletic Bilbao':448,
 'Real Betis':449, 'Celta Vigo':450, 'Valencia':461, 'Sevilla':481,
 'Osasuna':479, 'Espanyol':452, 'Alavés':463, 'Deportivo La Coruña':242,
 'Elche':468, 'Getafe':1860, 'Levante':1853, 'Málaga':573,
 'Racing Santander':456, 'Almería':1861, 'Girona':110062, 'Mallorca':453,
 'Granada':110832, 'Las Palmas':472, 'Sporting de Gijón':459,
 'Valladolid':462, 'Eibar':467, 'Leganés':100888, 'Cádiz':1968,
 'Andorra':114554, 'Burgos':10846, 'Castellón':100852, 'Tenerife':260,
 'Ceuta':1894, 'Albacete':1854, 'Eldense':131110, 'Sabadell':15021,
 'Celta Fortuna':110716,
 'Stade Rennais FC':74, 'RC Strasbourg Alsace':76,
 'Racing Club de Lens':64, 'Auxerre':57, 'Troyes':294, 'Havre AC':1738,
 'Le Mans':1739, 'Red Star FC':111273, 'Rodez Aveyron':111659,
 'Laval':1814, 'Dunkerque':111276, 'Nancy':1823, 'Dijon':110569,
 'Sochaux':226, 'Boulogne':132680,
 'Inter Miami CF':112893, 'LA Galaxy':697, 'Atlanta United':112885,
 'Seattle Sounders FC':111144, 'St Louis City FC':113018,
 'Sporting Kansas City':696, 'Vancouver Whitecaps FC':101112,
 'New York Red Bulls':689, 'Houston Dynamo FC':698,
 'Neom':131798, 'Ettifaq FC':112096, 'Al-Diriyah':113224,
 'Al Riyadh SC':113037, 'Al-Fateh':112390, 'Abha':113058,
 'Al-Faisaly':112389, 'Sporting':237, 'SL Benfica':234,
 'Gil Vicente':1888, 'Estrela Amadora':718, 'CD Nacional':1891,
 'R.S.C Anderlecht':229, 'Royal Antwerp FC':230, 'Union SG':2014,
 'Leuven':100087, 'Mechelen':110724, 'La Louvière':132231,
 'Beveren':110913, 'Inter':131682, 'Milan':131681, 'AS Roma':52,
 'Atalanta':115845, 'AC Monza':111811, 'Virtus Entella':113147,
 'Galatasaray Istanbul':325, 'Fenerbahçe Istanbul':326,
 'Beşiktaş Istanbul':327, 'Istanbul Başakşehir FK':101014,
 'Rizespor':101037, 'Alanyaspor':113142, 'Çorum FK':132868,
 'Kasımpaşa Istanbul':111339, 'Amedspor':132392,
 'St Patrick’s Athletic':423, 'Drogheda':1572, 'Mjällby AI':112072,
 'Beijing Sinobo Guoan':111768, 'Shandong Luneng Taishan':111724,
 'Shanghai Greenland Shenhua':110955, 'Chengdu Rongcheng':116360,
 'Zhejiang':112163, 'Tianjin TEDA':111774, 'Henan Jianye':111779,
 'Dalian Yingbo':132305, 'Qingdao West Coast':131488,
 'Qingdao Hainiu':131173, 'Chongqing Tonglianglong':132784,
 'Bodø/Glimt':918, 'Molde':417, 'Rosenborg':298, 'Viking':300,
 'Tromsø':418, 'Vålerenga':920, 'Lillestrøm':299,
 'Fredrikstad':2041, 'Sandefjord':1757, 'Kristiansund':113459,
 'Aalesund':1755, 'Hamarkameratene':1756, 'KFUM Oslo':131491, 'Start':1524,
 'FC Red Bull Salzburg':191, 'SK Sturm Graz':209,
 'SK Rapid Wien':254, 'FK Austria Wien':256, 'SCR Altach':15009,
 'TSV Hartberg':2017, 'Grasshopper':322, 'Dundee':180,
 'St Mirren':100805, 'Hearts':80, 'St Johnstone':100804,
 'Aarhus GF':271, 'OB Odense':272,
 'ATK Mohun Bagan':113146, 'Mumbai City':113300,
 'Kerala Blasters':113299, 'Bengaluru':113302,
 'Chennaiyin':113297, 'Odisha':113257,
 'Goa':113298, 'Jamshedpur':114168, 'RoundGlass Punjab':115202,
 'Ulsan HD':1473, 'Jeju SK':1478,
 'Oțelul Galați':110072, 'Botoșani':110752,
 'Voluntari':113182, 'Csíkszereda Ciuc':114546,
 'Argeș Pitești':100759,
 'Petrolul':110078,
 'Tigres UANL':1970, 'Pumas UNAM':1881, 'Atlas FC':101114,
 'Tijuana':111678, 'Querétaro':110150, 'Atlante FC':101116,
 'San Lorenzo':1013, 'Racing Club':101085,
 'Estudiantes':101083, 'Talleres':112670,
 'Gimnasia':101084, 'Belgrano':111022,
 'Argentinos Jrs':111019, 'Newell’s':110396,
 'Instituto Córdoba':110953, 'Unión':111716,
 'Gimnasia de Mendonza':113050,
 '(W) Fleury':116036, '(W) Le Havre':116416,
 '(W)Strasbourg':131724, '(W)RC Lens':132588,
 '(W) Nantes':116417, '(W) Montpellier HSC':116037,
 '(W) Bayern Munich':115995, '(W) TSG Hoffenheim':115999,
 '(W) Bayer Leverkusen':115996, '(W) SV Werder Bremen':116004,
 '(W) Union Berlin':132589, '(W) Mainz 05':132866,
 '(W) Atlético Madrid':116327, '(W) UDG Tenerife':116332,
 '(W) Athletic Bilbao':116328, '(W) Sevilla':116337,
 '(W) Valencia':116339, '(W) Badalona Women':131125,
 '(W) Granada':131391, '(W) Espanyol':131733,
 '(W) Deportivo Abanca':131720, '(W) Alavés':116329,
 '(W) Angel City':116311, '(W) San Diego Wave':116312,
 '(W) Portland Thorns':116302, '(W) Seattle Reign':116300,
 '(W) Boston Legacy':132697, '(W) Chicago Stars':116305,
 '(W) Denver Summit':132698, '(W) Racing Louisville':116308,
 '(W) London City':132176, '(W) Tottenham':116011,
 '(W) West Ham':116014,
}

teams_by_id = {t['teamid']: t for t in teams}
by_name_gender = {}
for t in teams:
    by_name_gender.setdefault((t['teamname'].casefold(), t['gender']), []).append(t)

def amount(raw):
    m = re.fullmatch(r'€([0-9]+),([0-9]{2})([MK])', raw)
    assert m, raw
    scale = 1000000 if m[3] == 'M' else 1000
    return (int(m[1])*100+int(m[2]))*scale//100

result = {}
unmatched = []
for name, raw in budgets.items():
    gender = int(name.startswith('(W)'))
    lookup = name.removeprefix('(W) ').removeprefix('(W)')
    matches = by_name_gender.get((lookup.casefold(), gender), [])
    if name in aliases:
        team = teams_by_id.get(aliases[name])
        assert team and team['gender'] == gender, (name, aliases[name], team)
        assert not matches or matches == [team], (name, matches, team)
    elif len(matches) == 1:
        team = matches[0]
    else:
        unmatched.append(name)
        continue
    assert team['teamid'] not in result, (name, team)
    result[team['teamid']] = {'budgetEur': amount(raw), 'sourceName': name,
                              'match': 'REVIEWED_ALIAS' if name in aliases else 'EXACT_NAME_GENDER'}

assert set(aliases).issubset(budgets), set(aliases) - set(budgets)
print('budget mapped', len(result), 'unmatched', len(unmatched), unmatched, file=sys.stderr)
out = {'version':'FC27_BASE', 'source':{
    'teams':'eafc-db-kit/templates/FC 27/fifa_ng_db.db',
    'teamsSha256':'92938136ad6a0e1ba272cecf5df07ddc2a38bbe18913df5c5b253206acb18641',
    'budgetUrl':'https://fifauteam.com/transfer-budget-list-fc-27-career-mode/',
    'budgetHtmlSha256':'faeb91863553cf29efc0660f015f8318b83c521f68dd6f4fe4cf3b324e2af330',
    'budgetObservedAt':'2026-12-26', 'budgetContext':'NEW_MANAGER_ORIGINAL_DEFAULT',
 }, 'starBoundaries':bounds, 'clubs':{
    str(t['teamid']):[t['overallrating'],result.get(t['teamid'])] for t in teams
 }}
output_path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print('total teams',len(teams),'budget rows',len(result))
