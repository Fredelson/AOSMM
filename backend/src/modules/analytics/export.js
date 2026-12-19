/** Spreadsheet-safe export without an added dependency. OOXML text cells use
 * inline strings (never formulas); CSV neutralizes spreadsheet formula prefixes. */
import {crc32} from 'node:zlib';
import {keys} from './provider.js';
// eslint-disable-next-line no-control-regex -- XML 1.0 forbids these control characters.
const sanitize=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
const csvCell=value=>{
    let s=sanitize(value);
    if(typeof value==='string'&&/^\s*[=+\-@]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
};
export function exportTables(report){
    const postHeader=['Target ID','Post ID','Revision','Title','Campaign','Platform','Source','Publication receipt','External ID','Measured UTC','Captured UTC',...keys,'Engagement (likes + comments + shares)','Engagement / reach (%)'];
    const postRows=rows=>[postHeader,...rows.map(r=>[r.targetId,r.postId,r.revisionNumber,r.title,r.campaign,r.platform,r.source,r.receipt,r.externalPostId,r.measuredAt,r.capturedAt,...keys.map(k=>r.metrics[k]),r.engagement,r.rate])];
    const groups=[['Platform','Campaign','Measured targets',...keys.flatMap(k=>[k,k+' available targets'])]];
    for(const p of [...report.platforms,...report.campaigns])groups.push([p.platform,p.campaign||'',p.count,...keys.flatMap(k=>[p.metrics[k].value,p.metrics[k].available])]);
    return [
        {name:'Latest posts',rows:postRows(report.rows)},
        {name:'Post history',rows:postRows(report.history)},
        {name:'Follower history',rows:[['Platform','Account ID','Source','Measured UTC','Captured UTC','Followers'],...report.accountHistory.map(a=>[a.platform,a.accountId,a.source,a.measuredAt,a.capturedAt,a.followers])]},
        {name:'Summary',rows:groups},
        {name:'Notes',rows:[['Source',report.source],['Dubai dates',report.from+' to '+report.to],['Platform',report.platform],['Meaning','Latest cumulative snapshot per target within range; missing cells are unavailable, not zero.'],['Reach','Sum of post reach is not unique audience.'],['Manual','Administrator-reported counts, not provider verified.'],['Engagement','Likes + comments + shares only when all known; rate divides by positive reach.']]}
    ];
}
export function exportCsv(report,table='posts'){
    const sheets=exportTables(report),sheet=table==='followers'?sheets[2]:table==='summary'?sheets[3]:table==='history'?sheets[1]:sheets[0];
    return '\uFEFF'+sheet.rows.map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
const esc=value=>sanitize(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function col(index){let name='';for(let n=index+1;n;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name;}
const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function worksheet(rows){
    return xml+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>{
        const ref=col(j)+(i+1);
        if(v===null||v===undefined)return '<c r="'+ref+'"/>';
        if(typeof v==='number'&&Number.isFinite(v))return '<c r="'+ref+'"><v>'+v+'</v></c>';
        return '<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';
    }).join('')+'</row>').join('')+'</sheetData></worksheet>';
}
/** Minimal ZIP store format with CRC32, bounded sizes by report row limit. */
function zip(files){
    const local=[],central=[];let offset=0;
    for(const [name,content] of files){
        const n=Buffer.from(name),b=Buffer.from(content),crc=crc32(b),h=Buffer.alloc(30),c=Buffer.alloc(46);
        h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt32LE(crc,14);h.writeUInt32LE(b.length,18);h.writeUInt32LE(b.length,22);h.writeUInt16LE(n.length,26);
        c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt32LE(crc,16);c.writeUInt32LE(b.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
        local.push(h,n,b);central.push(c,n);offset+=h.length+n.length+b.length;
    }
    const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
    return Buffer.concat([...local,directory,end]);
}
export function exportXlsx(report){
    const sheets=exportTables(report);
    const ns='http://schemas.openxmlformats.org/package/2006/relationships',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const files=[
        ['[Content_Types].xml',xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>'],
        ['_rels/.rels',xml+'<Relationships xmlns="'+ns+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
        ['xl/workbook.xml',xml+'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+esc(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>'],
        ['xl/_rels/workbook.xml.rels',xml+'<Relationships xmlns="'+ns+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'</Relationships>'],
        ...sheets.map((s,i)=>['xl/worksheets/sheet'+(i+1)+'.xml',worksheet(s.rows)])
    ];
    return zip(files);
}
