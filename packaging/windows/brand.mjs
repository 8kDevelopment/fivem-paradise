import * as R from 'resedit'; import fs from 'fs';
const f=process.argv[2], [major,minor=0,patch=0]=process.argv[3].split('.').map(Number), exe=R.NtExecutable.from(fs.readFileSync(f),{ignoreCert:true}), res=R.NtExecutableResource.from(exe);
const ico=R.Data.IconFile.from(fs.readFileSync(new URL('./icon.ico',import.meta.url))); const g=R.Resource.IconGroupEntry.fromEntries(res.entries); R.Resource.IconGroupEntry.replaceIconsForResource(res.entries,g[0].id,g[0].lang,ico.icons.map(i=>i.data));
const v=R.Resource.VersionInfo.fromEntries(res.entries)[0]; v.setFileVersion(major,minor,patch,0,1033); v.setProductVersion(major,minor,patch,0,1033);
for(const l of v.getAllLanguagesForStringValues()) v.setStringValues(l,{FileDescription:'FiveM Paradise',ProductName:'FiveM Paradise',CompanyName:'FiveM Paradise',LegalCopyright:'',InternalName:'FiveM Paradise',OriginalFilename:'FiveM Paradise.exe'}); v.outputToResourceEntries(res.entries);
res.outputResource(exe); fs.writeFileSync(f,Buffer.from(exe.generate()));
