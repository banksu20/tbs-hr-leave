BEGIN;
ALTER TABLE tbs_travel_payee DROP CONSTRAINT IF EXISTS tbs_travel_payee_kbank;
ALTER TABLE tbs_travel_payee ADD CONSTRAINT tbs_travel_payee_kbank CHECK(bank='กสิกรไทย' AND account ~ '^[0-9]{10}$') NOT VALID;
CREATE OR REPLACE FUNCTION tbs_travel_payee_save(uid text,v jsonb,actor text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE id_no text:=regexp_replace(COALESCE(v->>'idNo',''),'[^0-9]','','g'); acct text:=regexp_replace(COALESCE(v->>'account',''),'[^0-9]','','g'); BEGIN
 IF length(btrim(COALESCE(v->>'nameTh',''))) NOT BETWEEN 2 AND 120 OR length(btrim(COALESCE(v->>'nameEn',''))) NOT BETWEEN 2 AND 120 THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Enter your name in Thai and English.');
 END IF;
 IF length(btrim(COALESCE(v->>'position',''))) NOT BETWEEN 2 AND 120 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Enter your position.'); END IF;
 IF id_no!~'^[0-9]{13}$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','The ID card number must have 13 digits.'); END IF;
 IF COALESCE(NULLIF(btrim(v->>'bank'),''),'กสิกรไทย')<>'กสิกรไทย' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Only Kasikorn Bank (KBank) accounts can be used.'); END IF;
 IF acct!~'^[0-9]{10}$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','The KBank account number must have 10 digits.'); END IF;
 INSERT INTO tbs_travel_payee(user_id,name_th,name_en,position,id_no,bank,account,updated_by)
  VALUES(uid,btrim(v->>'nameTh'),btrim(v->>'nameEn'),btrim(v->>'position'),id_no,'กสิกรไทย',acct,actor)
  ON CONFLICT(user_id) DO UPDATE SET name_th=EXCLUDED.name_th,name_en=EXCLUDED.name_en,position=EXCLUDED.position,id_no=EXCLUDED.id_no,
   bank=EXCLUDED.bank,account=EXCLUDED.account,updated_at=now(),updated_by=EXCLUDED.updated_by;
 RETURN jsonb_build_object('ok',true);
END $$;
COMMIT;
