BEGIN;
CREATE OR REPLACE FUNCTION tbs_trip_card_text(body text,size text,color text,bold boolean DEFAULT false,margin text DEFAULT 'none') RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object('type','text','text',body,'size',size,'color',color,'weight',CASE WHEN bold THEN 'bold' ELSE 'regular' END,'wrap',true,'margin',margin);
$$;
CREATE OR REPLACE FUNCTION tbs_trip_card_amount(label text,sub text,amount numeric) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object('type','box','layout','horizontal','spacing','md','contents',jsonb_build_array(
  jsonb_build_object('type','box','layout','vertical','flex',5,'contents',jsonb_build_array(tbs_trip_card_text(label,'sm','#0F172A'))
   ||CASE WHEN COALESCE(sub,'')<>'' THEN jsonb_build_array(tbs_trip_card_text(sub,'xxs','#64748B')) ELSE '[]'::jsonb END),
  jsonb_build_object('type','text','text','฿'||to_char(amount,'FM999,999,990.00'),'size','sm','weight','bold','color','#0F172A','align','end','flex',3)));
$$;
CREATE OR REPLACE FUNCTION tbs_trip_card_button(th text,en text,uri text,main boolean) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
 SELECT jsonb_build_object('type','box','layout','vertical','cornerRadius','10px','paddingAll','10px','backgroundColor',CASE WHEN main THEN '#0E7490' ELSE '#F1F5F9' END,
  'action',jsonb_build_object('type','uri','label',left(en,40),'uri',uri),'contents',jsonb_build_array(
   jsonb_build_object('type','text','text',th,'size','sm','weight','bold','align','center','color',CASE WHEN main THEN '#FFFFFF' ELSE '#0F172A' END),
   jsonb_build_object('type','text','text',en,'size','xs','align','center','color',CASE WHEN main THEN '#CFFAFE' ELSE '#475569' END)));
$$;

CREATE OR REPLACE FUNCTION tbs_trip_notice(t tbs_trips) RETURNS void LANGUAGE plpgsql AS $$
DECLARE j jsonb:=tbs_trip_json(t,false); r record; n integer; rest numeric; f text;
 lines jsonb:='[]'::jsonb; notes jsonb:='[]'::jsonb; body jsonb; foot jsonb;
 flagged boolean:=t.status='flagged'; own boolean:=t.mode IN ('car','motorcycle'); can_fix boolean:=tbs_trip_fix_block(t) IS NULL;
 page text:='https://liff.line.me/2008617589-89gR1Y3Y/travel'; BEGIN
 IF t.user_id IS NULL OR t.user_id !~ '^U[0-9a-f]{32}$' THEN RETURN; END IF;
 IF own THEN lines:=jsonb_build_array(tbs_trip_card_amount('ระยะทาง / Distance',(j->>'km')||' กม. / km',(j->>'kmAmount')::numeric)); END IF;
 FOR r IN SELECT x.kind,x.amount,(SELECT count(*) FROM tbs_trip_receipt_proofs p WHERE p.receipt_id=x.id) proofs
  FROM tbs_trip_receipts x WHERE x.trip_id=t.id ORDER BY x.created_at,x.id LIMIT 10 LOOP
  lines:=lines||jsonb_build_array(tbs_trip_card_amount(
   CASE r.kind WHEN 'toll' THEN 'ทางด่วน / Toll' WHEN 'parking' THEN 'ที่จอดรถ / Parking' WHEN 'grab' THEN 'Grab' WHEN 'taxi' THEN 'แท็กซี่ / Taxi' ELSE 'อื่น ๆ / Other' END,
   CASE WHEN r.proofs>0 THEN 'แนบสลิปแล้ว / Slip added' END,r.amount));
 END LOOP;
 SELECT count(*),COALESCE(sum(z.amount) FILTER (WHERE z.k>10),0) INTO n,rest
  FROM (SELECT x.amount,row_number() OVER (ORDER BY x.created_at,x.id) k FROM tbs_trip_receipts x WHERE x.trip_id=t.id) z;
 IF n>10 THEN lines:=lines||jsonb_build_array(tbs_trip_card_amount('ใบเสร็จอีก '||(n-10)||' ใบ / '||(n-10)||' more receipts',NULL,rest)); END IF;
 IF n=0 THEN lines:=lines||jsonb_build_array(tbs_trip_card_text('ไม่มีใบเสร็จ / No receipts','xs','#64748B')); END IF;

 FOREACH f IN ARRAY t.flags[1:4] LOOP notes:=notes||jsonb_build_array(tbs_trip_card_text('• '||replace(tbs_trip_flag_text(f),' / ',chr(10)),'xs','#92400E')); END LOOP;
 IF (j->>'originalsWaiting')::int>0 THEN
  notes:=notes||jsonb_build_array(tbs_trip_card_text('• ส่งใบเสร็จตัวจริงให้บัญชีภายใน 7 วัน'||chr(10)||'Hand paper receipts to accounting within 7 days','xs','#92400E'));
 END IF;
 IF t.auto_closed THEN notes:=notes||jsonb_build_array(tbs_trip_card_text('• ปิดอัตโนมัติตอนเที่ยงคืน'||chr(10)||'Closed automatically at midnight','xs','#92400E')); END IF;

 body:=jsonb_build_array(
  tbs_trip_card_text(left(COALESCE((SELECT string_agg(x,', ') FROM jsonb_array_elements_text(j->'clients') x),'-'),200),'md','#0F172A',true),
  tbs_trip_card_text(to_char(t.trip_date,'DD/MM/YYYY')||' · '||CASE t.mode WHEN 'car' THEN 'รถส่วนตัว / Own car' WHEN 'motorcycle' THEN 'มอเตอร์ไซค์ / Motorcycle' WHEN 'grab' THEN 'Grab' ELSE 'แท็กซี่ / Taxi' END
   ||CASE WHEN own THEN '' ELSE ' · '||(j->>'km')||' กม. / km' END,'xs','#64748B'),
  tbs_trip_card_text(CASE WHEN t.purpose='deal' THEN 'ปิดการขาย / Close a deal'||COALESCE(' · '||NULLIF(t.deal_ref,''),'') ELSE 'ดูแลลูกค้า / Customer care' END,'xs','#64748B'),
  jsonb_build_object('type','separator','margin','lg','color','#E2E8F0'),
  jsonb_build_object('type','box','layout','vertical','margin','lg','spacing','md','contents',lines));
 IF notes<>'[]'::jsonb THEN
  body:=body||jsonb_build_array(jsonb_build_object('type','box','layout','vertical','margin','lg','spacing','sm','paddingAll','12px','cornerRadius','10px','backgroundColor','#FFFBEB','contents',notes));
 END IF;
 body:=body||jsonb_build_array(tbs_trip_card_text(CASE WHEN can_fix THEN 'แก้ไขได้จนกว่าบัญชีจะดำเนินการ'||chr(10)||'You can edit this until accounting handles it.'
  ELSE 'ถ้าไม่ถูกต้อง แจ้งฝ่ายบัญชีก่อนจ่ายเงิน'||chr(10)||'If anything is wrong, tell accounting before it is paid.' END,'xs','#64748B',false,'lg'));

 foot:=jsonb_build_array(tbs_trip_card_button('ดูใบขอเบิก','See the form',page||chr(63)||'form='||t.id,true));
 IF can_fix THEN foot:=foot||jsonb_build_array(tbs_trip_card_button('แก้ไขหรือเพิ่มหลักฐาน','Edit or add evidence',page||chr(63)||'fix='||t.id,false)); END IF;

 INSERT INTO tbs_sync_jobs(kind,user_id,payload) VALUES('line',t.user_id,jsonb_build_object('to',t.user_id,'messages',jsonb_build_array(jsonb_build_object('type','flex',
  'altText',left('Travel claim / เบิกค่าเดินทาง: ตรวจสอบรายการของคุณ / Check your claim · '||(j->>'total')||' THB',300),
  'contents',jsonb_build_object('type','bubble',
   'header',jsonb_build_object('type','box','layout','vertical','paddingAll','18px','backgroundColor',CASE WHEN flagged THEN '#B45309' ELSE '#0E7490' END,'contents',jsonb_build_array(
    tbs_trip_card_text('เบิกค่าเดินทาง / Travel claim','xs',CASE WHEN flagged THEN '#FEF3C7' ELSE '#CFFAFE' END,true),
    tbs_trip_card_text('฿'||to_char((j->>'total')::numeric,'FM999,999,990.00'),'3xl','#FFFFFF',true,'sm'),
    tbs_trip_card_text(CASE WHEN flagged THEN 'รอฝ่ายบัญชีตรวจ'||chr(10)||'Waiting for accounting' ELSE 'ส่งบัญชีแล้ว'||chr(10)||'Sent to accounting' END,'sm','#FFFFFF',true,'sm'))),
   'body',jsonb_build_object('type','box','layout','vertical','paddingAll','18px','contents',body),
   'footer',jsonb_build_object('type','box','layout','vertical','spacing','sm','paddingAll','14px','contents',foot))))));
END $$;
COMMIT;
