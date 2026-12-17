import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','133_bigfive_english','133_bigfive_english'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const A='U'+'7'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,93,'Ploy','Sun','Ploy','SEO','active','employee')",[A]);

test('every Big Five question has English, and staff get both languages',async()=>{
 assert.equal((await q('SELECT count(*)::int n FROM tbs_bigfive_items WHERE text_en IS NULL OR btrim(text_en)=\'\''))[0].n,0);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_bigfive_items'))[0].n,60);
 await q("INSERT INTO tbs_assess_consent(user_id) VALUES($1)",[A]);
 const items=(await q('SELECT tbs_assess_state($1) r',[A]))[0].r.items;
 assert.equal(items.length,60);
 const one=items.find(i=>i.n===1);
 assert.equal(one.en,'Am the life of the party.');assert.equal(one.th,'เป็นสีสันของงานเลี้ยง');
 const quote=items.find(i=>i.n===9);
 assert.equal(quote.en,"Am not interested in other people's problems.");
});

test('scoring is unchanged',async()=>{
 const answers=Object.fromEntries((await q('SELECT n FROM tbs_bigfive_items')).map(r=>[String(r.n),3]));
 const s=(await q('SELECT tbs_bigfive_score($1::jsonb) s',[JSON.stringify(answers)]))[0].s;
 for(const d of ['E','A','C','S','O'])assert.equal(Number(s[d]),3);
});
