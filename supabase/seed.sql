-- OWNER: Ananya (supabase/).
-- seed.sql: Idempotent demo seed for Shree Ganesh Kirana.
-- 10 customers (Ramesh = ₹1,240 due), 3 suppliers (Sharma, Patel, Mehta),
-- 25 kirana items with Hindi/Gujarati aliases, and 14 days of realistic activity.

do $$
declare
  v_shop uuid := '11111111-1111-4111-8111-111111111111';

  -- Customers (10)
  c_ramesh uuid := '22222222-2222-4222-8222-222222222001';
  c_suresh uuid := '22222222-2222-4222-8222-222222222002';
  c_meena  uuid := '22222222-2222-4222-8222-222222222003';
  c_kamla  uuid := '22222222-2222-4222-8222-222222222004';
  c_kiran  uuid := '22222222-2222-4222-8222-222222222005';
  c_bhavna uuid := '22222222-2222-4222-8222-222222222006';
  c_dinesh uuid := '22222222-2222-4222-8222-222222222007';
  c_pooja  uuid := '22222222-2222-4222-8222-222222222008';
  c_mahesh uuid := '22222222-2222-4222-8222-222222222009';
  c_geeta  uuid := '22222222-2222-4222-8222-222222222010';

  -- Suppliers (3)
  s_sharma uuid := '33333333-3333-4333-8333-333333333001';
  s_patel  uuid := '33333333-3333-4333-8333-333333333002';
  s_mehta  uuid := '33333333-3333-4333-8333-333333333003';

  -- Items (25)
  i_sugar  uuid := '44444444-4444-4444-8444-444444444001';
  i_rice   uuid := '44444444-4444-4444-8444-444444444002';
  i_atta   uuid := '44444444-4444-4444-8444-444444444003';
  i_dal    uuid := '44444444-4444-4444-8444-444444444004';
  i_oil    uuid := '44444444-4444-4444-8444-444444444005';
  i_maggi  uuid := '44444444-4444-4444-8444-444444444006';
  i_lays   uuid := '44444444-4444-4444-8444-444444444007';
  i_parle  uuid := '44444444-4444-4444-8444-444444444008';
  i_milk   uuid := '44444444-4444-4444-8444-444444444009';
  i_tea    uuid := '44444444-4444-4444-8444-444444444010';
  i_salt   uuid := '44444444-4444-4444-8444-444444444011';
  i_besan  uuid := '44444444-4444-4444-8444-444444444012';
  i_moong  uuid := '44444444-4444-4444-8444-444444444013';
  i_ghee   uuid := '44444444-4444-4444-8444-444444444014';
  i_butter uuid := '44444444-4444-4444-8444-444444444015';
  i_surf   uuid := '44444444-4444-4444-8444-444444444016';
  i_soap   uuid := '44444444-4444-4444-8444-444444444017';
  i_paste  uuid := '44444444-4444-4444-8444-444444444018';
  i_poha   uuid := '44444444-4444-4444-8444-444444444019';
  i_suji   uuid := '44444444-4444-4444-8444-444444444020';
  i_jeera  uuid := '44444444-4444-4444-8444-444444444021';
  i_haldi  uuid := '44444444-4444-4444-8444-444444444022';
  i_mirchi uuid := '44444444-4444-4444-8444-444444444023';
  i_coffee uuid := '44444444-4444-4444-8444-444444444024';
  i_kurk   uuid := '44444444-4444-4444-8444-444444444025';

  tx uuid;
  o1 uuid := '55555555-5555-4555-8555-555555555001';
  o2 uuid := '55555555-5555-4555-8555-555555555002';
begin
  -- Clean existing demo shop data for clean re-seed
  delete from public.shops where id = v_shop;

  -- Shop
  insert into public.shops (id, name, owner_phone, upi_id, language, confirm_limit, employee_limit)
  values (v_shop, 'Shree Ganesh Kirana', '919825000000', 'ganeshkirana@upi', 'hinglish', 5000, 1000);

  -- Members (owner + employee)
  insert into public.shop_members (shop_id, role, display_name, phone)
  values
    (v_shop, 'owner', 'Ganeshbhai Patel', '919825000000'),
    (v_shop, 'employee', 'Raju Helper', '919825000099');

  -- 10 Customers + 3 Suppliers
  insert into public.parties (id, shop_id, type, name, phone, aliases, credit_limit, khata_token)
  values
    (c_ramesh, v_shop, 'customer', 'Ramesh Patel',       '919800000001', array['ramesh', 'ramesh bhai', 'rameshbhai', 'ramu'], 2000, 'demo-khata-ramesh-01'),
    (c_suresh, v_shop, 'customer', 'Suresh Shah',        '919800000002', array['suresh', 'suresh bhai', 'sureshbhai'], 2500, 'demo-khata-suresh-02'),
    (c_meena,  v_shop, 'customer', 'Meena Ben',          '919800000003', array['meena', 'meena ben', 'meenaben'], 1500, 'demo-khata-meena-03'),
    (c_kamla,  v_shop, 'customer', 'Kamla Devi',         '919800000004', array['kamla', 'kamla aunty', 'kamla devi'], 2000, 'demo-khata-kamla-04'),
    (c_kiran,  v_shop, 'customer', 'Kiran Joshi',        '919800000005', array['kiran', 'kiran bhai'], 1500, 'demo-khata-kiran-05'),
    (c_bhavna, v_shop, 'customer', 'Bhavna Modi',        '919800000006', array['bhavna', 'bhavna ben', 'bhavnaben'], 1500, 'demo-khata-bhavna-06'),
    (c_dinesh, v_shop, 'customer', 'Dinesh Parmar',      '919800000007', array['dinesh', 'dinesh bhai'], 3000, 'demo-khata-dinesh-07'),
    (c_pooja,  v_shop, 'customer', 'Pooja Sharma',       '919800000008', array['pooja', 'pooja ben'], 1000, 'demo-khata-pooja-08'),
    (c_mahesh, v_shop, 'customer', 'Mahesh Verma',       '919800000009', array['mahesh', 'mahesh ji', 'maheshbhai'], 3000, 'demo-khata-mahesh-09'),
    (c_geeta,  v_shop, 'customer', 'Geeta Ben',          '919800000010', array['geeta', 'geeta ben', 'geetaben'], 1500, 'demo-khata-geeta-10'),
    (s_sharma, v_shop, 'supplier', 'Sharma Traders',     '919800000101', array['sharma', 'sharma ji', 'sharma traders', 'sharma tredars'], null, 'demo-khata-sharma-s1'),
    (s_patel,  v_shop, 'supplier', 'Patel Wholesale',    '919800000102', array['patel wholesale', 'patel bhai', 'patel'], null, 'demo-khata-patel-s2'),
    (s_mehta,  v_shop, 'supplier', 'Mehta Distributors', '919800000103', array['mehta', 'mehta ji', 'mehta distributors'], null, 'demo-khata-mehta-s3');

  -- 25 Kirana Items with Hindi & Gujarati aliases
  insert into public.items (id, shop_id, name, unit, aliases, sell_price, buy_price, pack_sizes, last_bought_at, last_khatam_at)
  values
    (i_sugar,  v_shop, 'Sugar',                'kg',  array['cheeni', 'chini', 'khand', 'shakkar', 'sugar'],                 45,  42,  '{"bori": 50}'::jsonb, now() - interval '6 days', null),
    (i_rice,   v_shop, 'Rice',                 'kg',  array['chawal', 'chaval', 'rice', 'chokha', 'basmati'],                60,  54,  '{"bori": 50}'::jsonb, now() - interval '8 days', null),
    (i_atta,   v_shop, 'Wheat flour',          'kg',  array['atta', 'aata', 'lot', 'gehu ka atta', 'ghau no lot'],         40,  35,  '{"bori": 50}'::jsonb, now() - interval '5 days', null),
    (i_dal,    v_shop, 'Toor dal',             'kg',  array['dal', 'daal', 'toor dal', 'tuver dal', 'arhar'],               140, 126, '{"bori": 50}'::jsonb, now() - interval '9 days', null),
    (i_oil,    v_shop, 'Fortune oil',          'l',   array['tel', 'oil', 'fortune', 'fortune tel', 'singtel'],             150, 138, '{"peti": 12}'::jsonb, now() - interval '7 days', null),
    (i_maggi,  v_shop, 'Maggi',                'pkt', array['maggi', 'maggie', 'noodles', 'megi'],                           14,  12,  '{"peti": 24}'::jsonb, now() - interval '10 days', now() - interval '1 day'),
    (i_lays,   v_shop, 'Lay''s Classic Salted','pkt', array['lays blue', 'lays', 'chips', 'blue lays', 'wafer'],             20,  17,  '{"peti": 24}'::jsonb, now() - interval '4 days', null),
    (i_parle,  v_shop, 'Parle-G',              'pkt', array['parle g', 'parle', 'biscuit', 'biskut'],                        10,  8.5, '{"peti": 24}'::jsonb, now() - interval '5 days', null),
    (i_milk,   v_shop, 'Milk',                 'l',   array['doodh', 'dudh', 'milk', 'amul', 'taaza'],                       66,  60,  '{}'::jsonb,           now() - interval '1 day', null),
    (i_tea,    v_shop, 'Tea',                  'kg',  array['chai patti', 'chai', 'tea', 'cha'],                            500, 440, '{}'::jsonb,           now() - interval '11 days', null),
    (i_salt,   v_shop, 'Tata Salt',            'kg',  array['namak', 'meethu', 'mithu', 'salt', 'tata namak'],               28,  24,  '{"bori": 25}'::jsonb, now() - interval '12 days', null),
    (i_besan,  v_shop, 'Besan',                'kg',  array['besan', 'chana lot', 'chana atta', 'gram flour'],               95,  84,  '{"bori": 25}'::jsonb, now() - interval '6 days', null),
    (i_moong,  v_shop, 'Moong dal',            'kg',  array['moong dal', 'mung dal', 'mug dal', 'hari dal'],                130, 118, '{"bori": 50}'::jsonb, now() - interval '10 days', null),
    (i_ghee,   v_shop, 'Amul Ghee',            'l',   array['ghee', 'tuup', 'amul ghee', 'desi ghee'],                    620, 575, '{}'::jsonb,           now() - interval '13 days', null),
    (i_butter, v_shop, 'Amul Butter',          'pkt', array['butter', 'makhan', 'maska', 'amul butter'],                     56,  50,  '{"peti": 20}'::jsonb, now() - interval '3 days', null),
    (i_surf,   v_shop, 'Surf Excel',           'pkt', array['surf', 'surf excel', 'kapda powder', 'detergent'],              10,  8.5, '{"peti": 24}'::jsonb, now() - interval '7 days', null),
    (i_soap,   v_shop, 'Lifebuoy Soap',        'pc',  array['sabun', 'sabu', 'soap', 'lifebuoy'],                            36,  31,  '{"peti": 24}'::jsonb, now() - interval '9 days', null),
    (i_paste,  v_shop, 'Colgate Toothpaste',   'pc',  array['colgate', 'manjan', 'toothpaste', 'paste'],                     65,  56,  '{"peti": 12}'::jsonb, now() - interval '11 days', null),
    (i_poha,   v_shop, 'Poha',                 'kg',  array['poha', 'pauva', 'chivda'],                                      60,  52,  '{"bori": 25}'::jsonb, now() - interval '8 days', null),
    (i_suji,   v_shop, 'Suji',                 'kg',  array['suji', 'sooji', 'rava', 'ravo'],                                55,  47,  '{"bori": 25}'::jsonb, now() - interval '10 days', null),
    (i_jeera,  v_shop, 'Jeera',                'kg',  array['jeera', 'jira', 'jiru', 'cumin'],                              480, 430, '{}'::jsonb,           now() - interval '14 days', null),
    (i_haldi,  v_shop, 'Haldi Powder',         'pkt', array['haldi', 'haldar', 'turmeric'],                                  35,  29,  '{"peti": 20}'::jsonb, now() - interval '8 days', null),
    (i_mirchi, v_shop, 'Mirchi Powder',        'pkt', array['mirchi', 'marchu', 'lal mirch', 'chilli'],                      45,  38,  '{"peti": 20}'::jsonb, now() - interval '8 days', null),
    (i_coffee, v_shop, 'Nescafe Sachet',       'pkt', array['coffee', 'kofi', 'nescafe'],                                    10,  8,   '{"peti": 48}'::jsonb, now() - interval '6 days', null),
    (i_kurk,   v_shop, 'Kurkure',              'pkt', array['kurkure', 'kurkura', 'namkeen'],                               20,  17,  '{"peti": 24}'::jsonb, now() - interval '4 days', null);

  -- === 14 DAYS OF REALISTIC PURCHASES, PAYMENTS & UDHAAR ===

  -- Day -13: Purchase from Sharma Traders (₹14,000) + partial payment (₹6,000) -> Sharma due = ₹8,000
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'purchase', s_sharma, 14000, 'Sharma se 4 bori cheeni aur 3 bori chawal aaya 14000', 'Sharma Traders se maal aaya · ₹14,000 dena hai', 'voice', 'L1', now() - interval '13 days')
  returning id into tx;
  insert into public.transaction_items (shop_id, transaction_id, item_id, item_name, qty, unit, unit_price, amount, created_at) values
    (v_shop, tx, i_sugar, 'Sugar', 4, 'bori', 42, 8400, now() - interval '13 days'),
    (v_shop, tx, i_rice, 'Rice', 2, 'bori', 56, 5600, now() - interval '13 days');
  insert into public.stock_events (shop_id, item_id, party_id, kind, qty, unit, at) values
    (v_shop, i_sugar, s_sharma, 'purchase', 4, 'bori', now() - interval '13 days'),
    (v_shop, i_rice,  s_sharma, 'purchase', 2, 'bori', now() - interval '13 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'payment_out', s_sharma, 6000, 'Sharma ko 6000 UPI diye', 'Sharma Traders ko ₹6,000 diye · UPI ₹6,000', 'voice', 'L1', now() - interval '12 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at)
  values (v_shop, tx, 'upi', 6000, now() - interval '12 days');

  -- Day -12: Ramesh Patel credit sale #1 (₹1,540 udhaar)
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_ramesh, 1540, 'Ramesh ko 10 kilo atta, 4 kilo dal, 4 litre tel udhaar', 'Ramesh Patel: Wheat flour 10 kg ₹400, Toor dal 4 kg ₹560, Fortune oil 4 l ₹600 · total ₹1,540 · udhaar ₹1,540', 'voice', 'L1', now() - interval '12 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at)
  values (v_shop, tx, 'udhaar', 1540, now() - interval '12 days');
  insert into public.transaction_items (shop_id, transaction_id, item_id, item_name, qty, unit, unit_price, amount, created_at) values
    (v_shop, tx, i_atta, 'Wheat flour', 10, 'kg', 40, 400, now() - interval '12 days'),
    (v_shop, tx, i_dal,  'Toor dal',    4,  'kg', 140, 560, now() - interval '12 days'),
    (v_shop, tx, i_oil,  'Fortune oil', 4,  'l',  145, 580, now() - interval '12 days');

  -- Day -10: Purchase from Patel Wholesale (₹8,200) -> Patel due = ₹8,200
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'purchase', s_patel, 8200, 'Patel wholesale se 5 peti Maggi aur 4 peti Lays aayi 8200', 'Patel Wholesale se maal aaya · ₹8,200 dena hai', 'voice', 'L1', now() - interval '10 days')
  returning id into tx;
  insert into public.transaction_items (shop_id, transaction_id, item_id, item_name, qty, unit, unit_price, amount, created_at) values
    (v_shop, tx, i_maggi, 'Maggi', 5, 'peti', 12, 1440, now() - interval '10 days'),
    (v_shop, tx, i_lays,  'Lay''s Classic Salted', 4, 'peti', 17, 1632, now() - interval '10 days');
  insert into public.stock_events (shop_id, item_id, party_id, kind, qty, unit, at) values
    (v_shop, i_maggi, s_patel, 'purchase', 5, 'peti', now() - interval '10 days'),
    (v_shop, i_lays,  s_patel, 'purchase', 4, 'peti', now() - interval '10 days');

  -- Day -9: Suresh Shah sale (₹1,180 udhaar) + Kamla Devi sale (₹950 udhaar) + Meena Ben sale (₹420 udhaar)
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_suresh, 1180, 'Suresh ko 5 kilo chawal aur 1 kilo chai patti, 2 kilo besan udhaar', 'Suresh Shah: Rice 5 kg ₹300, Tea 1 kg ₹500, Besan 2 kg ₹190 · udhaar ₹1,180', 'voice', 'L1', now() - interval '9 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at)
  values (v_shop, tx, 'udhaar', 1180, now() - interval '9 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_kamla, 950, 'Kamla aunty ko 1 litre ghee aur 5 kilo cheeni udhaar', 'Kamla Devi: Amul Ghee 1 l ₹620, Sugar 5 kg ₹225 · udhaar ₹950', 'voice', 'L1', now() - interval '8 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at)
  values (v_shop, tx, 'udhaar', 950, now() - interval '8 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_meena, 420, 'Meena ben ko 3 kilo dal udhaar', 'Meena Ben: Toor dal 3 kg ₹420 · udhaar ₹420', 'voice', 'L1', now() - interval '8 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at)
  values (v_shop, tx, 'udhaar', 420, now() - interval '8 days');

  -- Day -7: Ramesh Patel payment_in ₹800 (UPI ₹500 + cash ₹300) -> Ramesh running balance = 1540 - 800 = 740
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'payment_in', c_ramesh, 800, 'Ramesh ne 800 diye, 500 UPI baaki cash', 'Ramesh Patel ne ₹800 diye · UPI ₹500 + cash ₹300', 'voice', 'L1', now() - interval '7 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values
    (v_shop, tx, 'upi',  500, now() - interval '7 days'),
    (v_shop, tx, 'cash', 300, now() - interval '7 days');

  -- Day -6: Purchase from Sharma Traders (₹6,500) -> Sharma due = 8000 + 6500 = ₹14,500
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'purchase', s_sharma, 6500, 'Sharma se 2 bori cheeni aur 2 bori atta aaya 6500', 'Sharma Traders se maal aaya · ₹6,500 dena hai', 'voice', 'L1', now() - interval '6 days')
  returning id into tx;
  insert into public.stock_events (shop_id, item_id, party_id, kind, qty, unit, at, cycle_days) values
    (v_shop, i_sugar, s_sharma, 'purchase', 2, 'bori', now() - interval '6 days', 7.0),
    (v_shop, i_atta,  s_sharma, 'purchase', 2, 'bori', now() - interval '6 days', 7.0);

  -- Day -5: Purchase from Mehta Distributors (₹4,600) -> Mehta due = ₹4,600
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'purchase', s_mehta, 4600, 'Mehta se sabun colgate aur biscuit aaya 4600', 'Mehta Distributors se maal aaya · ₹4,600 dena hai', 'voice', 'L1', now() - interval '5 days')
  returning id into tx;

  -- Day -5: Suresh Shah partial payment ₹500 (UPI 300 + cash 200) -> Suresh due = 1180 - 500 = ₹680
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'payment_in', c_suresh, 500, 'Suresh ne 500 diye, 300 UPI baaki cash', 'Suresh Shah ne ₹500 diye · UPI ₹300 + cash ₹200', 'voice', 'L1', now() - interval '5 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values
    (v_shop, tx, 'upi',  300, now() - interval '5 days'),
    (v_shop, tx, 'cash', 200, now() - interval '5 days');

  -- Day -4: Other customers udhaar + Dinesh settled
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_kiran, 310, 'Kiran ko 2 kilo besan aur 2 kilo poha udhaar', 'Kiran Joshi: Besan 2 kg ₹190, Poha 2 kg ₹120 · udhaar ₹310', 'voice', 'L1', now() - interval '4 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'udhaar', 310, now() - interval '4 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_bhavna, 540, 'Bhavna ben ko 3 litre tel aur 2 kilo cheeni udhaar', 'Bhavna Modi: Fortune oil 3 l ₹450, Sugar 2 kg ₹90 · udhaar ₹540', 'voice', 'L1', now() - interval '4 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'udhaar', 540, now() - interval '4 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_dinesh, 600, 'Dinesh ko 10 kilo chawal udhaar', 'Dinesh Parmar: Rice 10 kg ₹600 · udhaar ₹600', 'voice', 'L1', now() - interval '4 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'udhaar', 600, now() - interval '4 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'payment_in', c_dinesh, 600, 'Dinesh ne 600 UPI diye', 'Dinesh Parmar ne ₹600 diye · UPI ₹600', 'voice', 'L1', now() - interval '2 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'upi', 600, now() - interval '2 days');

  -- Day -3: Ramesh Patel credit sale #2 (₹500 udhaar) -> Ramesh balance = 740 + 500 = ₹1,240 EXACTLY!
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_ramesh, 500, 'Ramesh ko 4 kilo cheeni aur 1 kilo jeera udhaar', 'Ramesh Patel: Sugar 4 kg ₹180, Jeera 0.5 kg ₹240, Maggi 5 pkt ₹70 · total ₹500 · udhaar ₹500', 'voice', 'L1', now() - interval '3 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'udhaar', 500, now() - interval '3 days');
  insert into public.transaction_items (shop_id, transaction_id, item_id, item_name, qty, unit, unit_price, amount, created_at) values
    (v_shop, tx, i_sugar, 'Sugar', 4, 'kg', 45, 180, now() - interval '3 days'),
    (v_shop, tx, i_jeera, 'Jeera', 0.5, 'kg', 480, 240, now() - interval '3 days'),
    (v_shop, tx, i_maggi, 'Maggi', 6, 'pkt', 14, 80, now() - interval '3 days');

  -- Day -2 & -1: Pooja, Mahesh, Geeta + Maggi khatam reorder signal
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_pooja, 225, 'Pooja ko 5 kilo cheeni udhaar', 'Pooja Sharma: Sugar 5 kg ₹225 · udhaar ₹225', 'voice', 'L1', now() - interval '2 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'udhaar', 225, now() - interval '2 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_mahesh, 1650, 'Mahesh ko 10 kilo dal aur 5 kilo suji udhaar', 'Mahesh Verma: Toor dal 10 kg ₹1,400, Suji 5 kg ₹250 · udhaar ₹1,650', 'voice', 'L1', now() - interval '2 days')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'udhaar', 1650, now() - interval '2 days');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', c_geeta, 180, 'Geeta ben ko 4 kilo cheeni udhaar', 'Geeta Ben: Sugar 4 kg ₹180 · udhaar ₹180', 'voice', 'L1', now() - interval '1 day')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values (v_shop, tx, 'udhaar', 180, now() - interval '1 day');

  insert into public.stock_events (shop_id, item_id, kind, at, cycle_days) values
    (v_shop, i_maggi, 'khatam', now() - interval '1 day', 9.0);

  -- Today's walk-in cash/UPI sales (does NOT alter Ramesh's ₹1,240 due!)
  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', null, 340, '2 litre doodh aur 4 lays blue, 200 UPI baaki cash', 'Walk-in: Milk 2 l ₹132, Lay''s Classic Salted 4 pkt ₹80, Sugar 3 kg ₹135 · UPI ₹200 + cash ₹140', 'voice', 'L1', now() - interval '2 hours')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values
    (v_shop, tx, 'upi',  200, now() - interval '2 hours'),
    (v_shop, tx, 'cash', 140, now() - interval '2 hours');

  insert into public.transactions (id, shop_id, kind, party_id, total, raw_text, card_text, source, parsed_by, created_at)
  values (gen_random_uuid(), v_shop, 'sale', null, 180, '3 kilo chawal cash', 'Walk-in: Rice 3 kg ₹180 · cash ₹180', 'voice', 'L1', now() - interval '1 hour')
  returning id into tx;
  insert into public.payment_splits (shop_id, transaction_id, method, amount, paid_at) values
    (v_shop, tx, 'cash', 180, now() - interval '1 hour');

  -- Supplier price history across Sharma, Patel, Mehta (for supplier_price_comparison)
  insert into public.price_history (shop_id, item_id, supplier_id, side, price, unit, source, at) values
    (v_shop, i_sugar, s_sharma, 'buy',  42.00, 'kg',  'bill',  now() - interval '6 days'),
    (v_shop, i_sugar, s_patel,  'buy',  43.00, 'kg',  'bill',  now() - interval '10 days'),
    (v_shop, i_sugar, null,     'sell', 45.00, 'kg',  'owner', now() - interval '6 days'),
    (v_shop, i_maggi, s_patel,  'buy',  12.00, 'pkt', 'bill',  now() - interval '10 days'),
    (v_shop, i_maggi, s_mehta,  'buy',  12.50, 'pkt', 'bill',  now() - interval '12 days'),
    (v_shop, i_oil,   s_sharma, 'buy',  138.00,'l',   'bill',  now() - interval '7 days'),
    (v_shop, i_oil,   s_mehta,  'buy',  140.00,'l',   'bill',  now() - interval '9 days');

  -- Supplier orders (1 pending, 1 received)
  insert into public.orders (id, shop_id, supplier_id, status, sent_at, notes, created_at)
  values (o1, v_shop, s_patel, 'pending', now() - interval '12 hours', 'Maggi khatam reorder', now() - interval '12 hours');
  insert into public.order_items (shop_id, order_id, item_id, item_name, qty, unit, last_price)
  values (v_shop, o1, i_maggi, 'Maggi', 4, 'peti', 12.00);

  insert into public.orders (id, shop_id, supplier_id, status, sent_at, received_at, bill_total, notes, created_at)
  values (o2, v_shop, s_sharma, 'received', now() - interval '7 days', now() - interval '6 days', 6500, 'Sugar + Atta restock', now() - interval '7 days');
  insert into public.order_items (shop_id, order_id, item_id, item_name, qty, unit, last_price) values
    (v_shop, o2, i_sugar, 'Sugar', 2, 'bori', 42.00),
    (v_shop, o2, i_atta,  'Wheat flour', 2, 'bori', 35.00);

  -- Reminders & Corrections
  insert into public.reminders (shop_id, party_id, amount, channel, sent_at, status)
  values (v_shop, c_ramesh, 1240, 'whatsapp', now() - interval '1 day', 'sent');

  insert into public.corrections (shop_id, raw_text, wrong_json, fixed_json, layer, learned_aliases)
  values (
    v_shop,
    'Ramu ko 2 kilo cheeni udhaar',
    '{"party":{"name":"Ramu","isNew":true}}'::jsonb,
    '{"party":{"id":"22222222-2222-4222-8222-222222222001","name":"Ramesh Patel"}}'::jsonb,
    'L1',
    '[{"kind":"party","id":"22222222-2222-4222-8222-222222222001","alias":"ramu"}]'::jsonb
  );
end $$;
