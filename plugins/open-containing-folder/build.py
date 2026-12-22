import tarfile,os
src=r'D:\工作综合区\work\joplin-plugins\open-containing-folder'
out=os.path.join(src,'local.joplin.open-containing-folder-1.0.0.jpl')
with tarfile.open(out,'w',format=tarfile.USTAR_FORMAT) as tf:
    for name in ['manifest.json','index.js']:
        tf.add(os.path.join(src,name),arcname=name)
print('built',out,os.path.getsize(out))
with tarfile.open(out) as tf: print(tf.getnames())
