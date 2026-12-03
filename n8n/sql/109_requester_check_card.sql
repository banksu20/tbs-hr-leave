BEGIN;
CREATE OR REPLACE FUNCTION tbs_trip_notice(t tbs_trips) RETURNS void LANGUAGE plpgsql AS $$
DECLARE j jsonb:=tbs_trip_json(t,false); r record; n integer; items jsonb:='[]'::jsonb; extra jsonb:='[]'::jsonb; f text; BEGIN
 IF t.user_id IS NULL OR t.user_id !~ '^U[0-9a-f]{32}$' THEN RETURN; END IF;
 SELECT count(*) INTO n FROM tbs_trip_receipts WHERE trip_id=t.id;
 FOR r IN SELECT x.kind,x.amount,(SELECT count(*) FROM tbs_trip_receipt_proofs p WHERE p.receipt_id=x.id) proofs
  FROM tbs_trip_receipts x WHERE x.trip_id=t.id ORDER BY x.created_at,x.id LIMIT 10 LOOP
  items:=items||jsonb_build_array(tbs_trip_card_row(
   CASE r.kind WHEN 'toll' THEN 'ทางด่วน / Toll' WHEN 'parking' THEN 'ที่จอดรถ / Parking' WHEN 'grab' THEN 'Grab' WHEN 'taxi' THEN 'แท็กซี่ / Taxi' ELSE 'อื่น ๆ / Other' END,
   r.amount||' บาท'||CASE WHEN r.proofs>0 THEN ' · มีสลิป / Slip added' ELSE '' END));
 END LOOP;
 IF n=0 THEN items:=jsonb_build_array(tbs_trip_card_row('ใบเสร็จ / Receipts','ไม่มี / None')); END IF;
 IF n>10 THEN items:=items||jsonb_build_array(tbs_trip_card_row('อื่น ๆ / More','อีก '||(n-10)||' ใบ / '||(n-10)||' more receipts')); END IF;
 FOREACH f IN ARRAY t.flags[1:4] LOOP
  extra:=extra||jsonb_build_array(jsonb_build_object('type','text','text','⚑ '||tbs_trip_flag_text(f),'size','xs','color','#B45309','wrap',true));
 END LOOP;
 IF (j->>'originalsWaiting')::int>0 THEN
  extra:=extra||jsonb_build_array(jsonb_build_object('type','text','text','ส่งใบเสร็จตัวจริงให้บัญชีภายใน 7 วัน / Hand paper receipts to accounting within 7 days','size','xs','color','#B45309','wrap',true));
 END IF;
 IF t.auto_closed THEN
  extra:=extra||jsonb_build_array(jsonb_build_object('type','text','text','ปิดอัตโนมัติตอนเที่ยงคืน / Closed automatically at midnight','size','xs','color','#64748B','wrap',true));
 END IF;
 INSERT INTO tbs_sync_jobs(kind,user_id,payload) VALUES('line',t.user_id,jsonb_build_object('to',t.user_id,'messages',jsonb_build_array(jsonb_build_object('type','flex',
  'altText',left('Travel claim / เบิกค่าเดินทาง: ตรวจสอบรายการของคุณ / Check your claim · '||(j->>'total')||' THB',300),
  'contents',jsonb_build_object('type','bubble',
   'header',jsonb_build_object('type','box','layout','vertical','backgroundColor','#0E7490','paddingAll','16px','contents',jsonb_build_array(
    jsonb_build_object('type','text','text','เบิกค่าเดินทางของคุณ / Your travel claim','size','xs','color','#CFFAFE','weight','bold','wrap',true),
    jsonb_build_object('type','text','text','ตรวจสอบว่าถูกต้อง / Check it is correct','size','md','color','#FFFFFF','weight','bold','wrap',true),
    jsonb_build_object('type','text','text',to_char(t.trip_date,'DD/MM/YYYY'),'size','xs','color','#E0F2FE'))),
   'body',jsonb_build_object('type','box','layout','vertical','spacing','sm','contents',jsonb_build_array(
    tbs_trip_card_row('ลูกค้า / Client',left(COALESCE((SELECT string_agg(x,', ') FROM jsonb_array_elements_text(j->'clients') x),'-'),200)),
    tbs_trip_card_row('งาน / Purpose',CASE WHEN t.purpose='deal' THEN 'ปิดการขาย / Close a deal'||COALESCE(' · '||NULLIF(t.deal_ref,''),'') ELSE 'ดูแลลูกค้า / Customer care' END),
    tbs_trip_card_row('เดินทาง / Travel',CASE t.mode WHEN 'car' THEN 'รถส่วนตัว / Own car' WHEN 'motorcycle' THEN 'มอเตอร์ไซค์ / Motorcycle' WHEN 'grab' THEN 'Grab' ELSE 'แท็กซี่ / Taxi' END),
    tbs_trip_card_row('ระยะทาง / Distance',(j->>'km')||' km'||CASE WHEN t.mode IN ('car','motorcycle') THEN ' · '||(j->>'kmAmount')||' บาท' ELSE '' END),
    jsonb_build_object('type','separator','margin','md'))
    ||items||jsonb_build_array(
    jsonb_build_object('type','separator','margin','md'),
    jsonb_build_object('type','box','layout','baseline','margin','md','contents',jsonb_build_array(
     jsonb_build_object('type','text','text','รวม / Total','size','sm','color','#64748B','flex',2),
     jsonb_build_object('type','text','text',(j->>'total')||' บาท','size','xl','weight','bold','color','#0F172A','align','end','flex',4))),
    jsonb_build_object('type','text','text',CASE WHEN t.status='flagged' THEN 'รอฝ่ายบัญชีตรวจ / Waiting for accounting' ELSE 'ส่งบัญชีแล้ว / Sent to accounting' END,
     'size','sm','weight','bold','color',CASE WHEN t.status='flagged' THEN '#B45309' ELSE '#047857' END,'wrap',true))
    ||extra||jsonb_build_array(
    jsonb_build_object('type','text','text','ถ้าไม่ถูกต้อง แจ้งฝ่ายบัญชีก่อนจ่ายเงิน / If anything is wrong, tell accounting before it is paid.','size','xs','color','#64748B','wrap',true,'margin','md'))),
   'footer',jsonb_build_object('type','box','layout','vertical','contents',jsonb_build_array(jsonb_build_object('type','button','style','primary','color','#0891B2','height','sm',
    'action',jsonb_build_object('type','uri','label','ดูทริปของฉัน / My trips','uri','https://liff.line.me/2008617589-89gR1Y3Y/travel')))))))));
END $$;
COMMIT;
