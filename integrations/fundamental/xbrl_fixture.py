"""OFFLINE VALIDATION ONLY: project official consolidated XBRL instances into a
synthetic CompanyFacts-compatible fixture. Not a runtime adapter or full API dump."""
import decimal
import xml.etree.ElementTree as ET

I="{http://www.xbrl.org/2003/instance}"
def convert(path,cik,accession,filed,form,tags):
    raw=path.read_bytes()
    if len(raw)>32_000_000 or b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ValueError("Unsafe or oversized XML")
    root=ET.fromstring(raw)
    contexts={}; units={}
    for el in root:
        if el.tag==I+"context":
            entity=el.find(I+"entity"); period=el.find(I+"period")
            if entity is None or period is None: continue
            # Neither segment/scenario nor any other complex context allowed.
            if len(entity)!=1 or len(el)!=2 or entity[0].tag!=I+"identifier": continue
            ident=entity[0]
            if ident.get("scheme")!="http://www.sec.gov/CIK" or int(ident.text)!=cik: continue
            instant=period.findtext(I+"instant")
            start=period.findtext(I+"startDate"); end=period.findtext(I+"endDate")
            if instant and len(period)==1: contexts[el.get("id")]=(None,instant)
            elif start and end and len(period)==2: contexts[el.get("id")]=(start,end)
        if el.tag==I+"unit":
            measures=[x.text for x in el.findall(".//"+I+"measure")]
            if measures==["iso4217:USD"] and len(el)==1 and el[0].tag==I+"measure":
                units[el.get("id")]="USD"
            elif measures in (["iso4217:USD","xbrli:shares"],["iso4217:USD","shares"]) and len(el)==1 and el[0].tag==I+"divide":
                units[el.get("id")]="USD/shares"
    facts={}
    for el in root:
        if not el.tag.startswith("{http://fasb.org/us-gaap/"): continue
        tag=el.tag.split("}",1)[1]
        c=contexts.get(el.get("contextRef")); u=units.get(el.get("unitRef"))
        if tag not in tags or not c or not u or not el.text: continue
        try:
            value=decimal.Decimal(el.text.strip())
            if not value.is_finite(): continue
            value=int(value) if value==value.to_integral_value() else float(value)
        except decimal.InvalidOperation: continue
        f={"end":c[1],"val":value,"accn":accession,"filed":filed,"form":form,"decimals":el.get("decimals")}
        if c[0]: f["start"]=c[0]
        target=facts.setdefault(tag,{"units":{}})["units"].setdefault(u,[])
        if f not in target: target.append(f)
    return {"cik":cik,"facts":{"us-gaap":facts}}
