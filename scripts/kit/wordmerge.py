# merges the conflicting files of a running "git merge" word by word: wordmerge.py <file>...   (lines here are long)
import subprocess,sys,re,tempfile,os
def sh(*a): return subprocess.run(a,capture_output=True)
for f in sys.argv[1:]:
    v=[sh("git","show",f":{n}:{f}").stdout.decode() for n in (2,1,3)]; d=tempfile.mkdtemp(); ps=[]
    for i,t in enumerate(v):
        w=re.findall(r"\n|[^\S\n]+|\w+|[^\w\s]",t); p=os.path.join(d,str(i)); open(p,"w").write("\n".join("\\n" if x=="\n" else "="+x for x in w)+"\n"); ps.append(p)
    r=sh("git","merge-file","-p","--diff3",*ps); out=r.stdout.decode().split("\n")[:-1]; res="";n=0
    for l in out:
        if re.match(r"^(<<<<<<<|\|\|\|\|\|\|\||>>>>>>>)",l) or l=="=======": res+={"<":"«OURS:","|":"«BASE:","=":"«THEIRS:",">":"»END"}[l[0]]; n+=l[0]=="<"
        elif l=="\\n": res+="\n"
        else: res+=l[1:]
    open(f,"w").write(res); print(f,"left:",n)
