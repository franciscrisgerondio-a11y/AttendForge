import sys, fitz, json, base64
data=sys.stdin.buffer.read()
pdf=fitz.open(stream=data,filetype="pdf")
text=" ".join(page.get_text() for page in pdf)
cards=sys.argv[1]=="cards"
count=1 if cards else 7
for number in range(101,121):
    tag=f"S-{number}"
    assert text.count(tag)==count,(tag,text.count(tag),count,len(pdf))
if cards:
    # Rasterize the actual print areas at ordinary print resolution.
    codes=[]
    for page in pdf:
        for image in page.get_image_info():
            if image["width"]!=240 or image["height"]!=240:continue
            pix=page.get_pixmap(dpi=150,clip=fitz.Rect(image['bbox']),alpha=True)
            codes.append([pix.width,pix.height,base64.b64encode(pix.samples).decode('ascii')])
    assert len(codes)==20
    print(json.dumps(codes))
print(f"Verified {20*count} printed {sys.argv[1]} entries across {len(pdf)} pages.")
