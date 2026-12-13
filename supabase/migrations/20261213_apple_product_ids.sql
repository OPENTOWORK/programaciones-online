-- Product IDs de iOS: los cinco que no coincidían con App Store Connect.
-- Aplicada en producción el 13 dic 2026. Volver a ejecutarla no cambia nada.
-- El bloque DOWN del final no se ejecutó.
--
-- Qué hace:
--   Actualiza store_products.apple_product_id de Calistenia, ATHX, Crosstraining, Hype y Hyrox.
--   Sustituye en benefits la frase que nombra Android, solo en esas filas y en Básico si aún la tiene.
-- Qué no hace:
--   No toca Básico (el Product ID ya es el de App Store Connect).
--   No borra ni recrea filas. No cambia product_key, precios, google_product_id ni programaciones.
--   No modifica store_purchases, user_entitlements ni el historial. El acceso ya comprado sigue
--   unido por store_purchase_id, no por el Product ID. Un recibo antiguo conserva su product_id.
--
-- Idempotente: si el Product ID nuevo ya está en esa fila, no la vuelve a escribir.
-- Si el Product ID nuevo lo tiene otra fila, aborta sin cambiar nada.
-- Reversible: el bloque DOWN del final, ejecutado aparte, restaura los cinco Product IDs
-- y la frase anterior. No lo lances junto con el UP.

-- Comprobación ANTES (solo lectura).
-- select product_key, apple_product_id, google_product_id, benefits
-- from public.store_products
-- where product_key in (
--   'sub.basico.monthly', 'sub.calistenia.monthly', 'sub.athx.monthly',
--   'sub.crosstraining.monthly', 'sub.hype.monthly', 'sub.hyrox.monthly'
-- )
-- order by sort_order;

begin;

do $$
declare
  target record;
  owner text;
begin
  for target in
    select *
    from (values
      ('sub.calistenia.monthly', 'com.trainingprogline.app.sub.calistenia.monthly', 'com.trainingprogline.calistenia.monthly'),
      ('sub.athx.monthly', 'com.trainingprogline.app.sub.athx.monthly', 'com.trainingprogline.app.sub.athx.monthly.v2'),
      ('sub.crosstraining.monthly', 'com.trainingprogline.app.sub.crosstraining.monthly', 'com.trainingprogline.cross.monthly'),
      ('sub.hype.monthly', 'com.trainingprogline.app.sub.hype.monthly', 'com.trainingprogline.hype.monthly'),
      ('sub.hyrox.monthly', 'com.trainingprogline.app.sub.hyrox.monthly', 'com.trainingprogline.hyrox.monthly')
    ) as change(product_key, previous_id, next_id)
  loop
    if not exists (
      select 1 from public.store_products where product_key = target.product_key
    ) then
      raise exception 'No existe store_products.product_key = %', target.product_key;
    end if;

    select product_key into owner
    from public.store_products
    where apple_product_id = target.next_id
      and product_key <> target.product_key;

    if owner is not null then
      raise exception 'apple_product_id % ya pertenece a %', target.next_id, owner;
    end if;

    update public.store_products
    set apple_product_id = target.next_id,
        updated_at = now()
    where product_key = target.product_key
      and apple_product_id is distinct from target.next_id
      and apple_product_id = target.previous_id;

    if not exists (
      select 1
      from public.store_products
      where product_key = target.product_key
        and apple_product_id = target.next_id
    ) then
      raise exception
        'store_products.% no tiene el Product ID esperado ni el anterior. No se ha cambiado.',
        target.product_key;
    end if;
  end loop;
end $$;

update public.store_products
set benefits = (
      select coalesce(array_agg(
        case
          when benefit = 'En Android, iPhone y web con tu cuenta'
            then 'Accede a tus entrenamientos desde tus dispositivos con la misma cuenta.'
          else benefit
        end
        order by ordinality
      ), '{}')
      from unnest(benefits) with ordinality as item(benefit, ordinality)
    ),
    updated_at = now()
where product_key in (
    'sub.basico.monthly',
    'sub.calistenia.monthly',
    'sub.athx.monthly',
    'sub.crosstraining.monthly',
    'sub.hype.monthly',
    'sub.hyrox.monthly'
  )
  and 'En Android, iPhone y web con tu cuenta' = any(benefits);

commit;

-- Comprobación DESPUÉS (solo lectura). El resultado tiene que ser exactamente este:
--
-- sub.basico.monthly        com.trainingprogline.app.sub.basico.monthly
-- sub.calistenia.monthly    com.trainingprogline.calistenia.monthly
-- sub.athx.monthly          com.trainingprogline.app.sub.athx.monthly.v2
-- sub.crosstraining.monthly com.trainingprogline.cross.monthly
-- sub.hype.monthly          com.trainingprogline.hype.monthly
-- sub.hyrox.monthly         com.trainingprogline.hyrox.monthly
--
-- select product_key, apple_product_id, google_product_id
-- from public.store_products
-- where product_key like 'sub.%.monthly'
-- order by sort_order;
--
-- select count(*) as compras_sin_tocar from public.store_purchases;
-- select count(*) as derechos_sin_tocar from public.user_entitlements;

-- DOWN, solo si hay que deshacer el cambio de Product ID. Ejecutar aparte, no con el UP.
-- begin;
-- update public.store_products set apple_product_id = 'com.trainingprogline.app.sub.calistenia.monthly', updated_at = now()
--   where product_key = 'sub.calistenia.monthly' and apple_product_id = 'com.trainingprogline.calistenia.monthly';
-- update public.store_products set apple_product_id = 'com.trainingprogline.app.sub.athx.monthly', updated_at = now()
--   where product_key = 'sub.athx.monthly' and apple_product_id = 'com.trainingprogline.app.sub.athx.monthly.v2';
-- update public.store_products set apple_product_id = 'com.trainingprogline.app.sub.crosstraining.monthly', updated_at = now()
--   where product_key = 'sub.crosstraining.monthly' and apple_product_id = 'com.trainingprogline.cross.monthly';
-- update public.store_products set apple_product_id = 'com.trainingprogline.app.sub.hype.monthly', updated_at = now()
--   where product_key = 'sub.hype.monthly' and apple_product_id = 'com.trainingprogline.hype.monthly';
-- update public.store_products set apple_product_id = 'com.trainingprogline.app.sub.hyrox.monthly', updated_at = now()
--   where product_key = 'sub.hyrox.monthly' and apple_product_id = 'com.trainingprogline.hyrox.monthly';
-- update public.store_products
-- set benefits = (
--       select coalesce(array_agg(
--         case
--           when benefit = 'Accede a tus entrenamientos desde tus dispositivos con la misma cuenta.'
--             then 'En Android, iPhone y web con tu cuenta'
--           else benefit
--         end
--         order by ordinality
--       ), '{}')
--       from unnest(benefits) with ordinality as item(benefit, ordinality)
--     ),
--     updated_at = now()
-- where product_key like 'sub.%.monthly'
--   and 'Accede a tus entrenamientos desde tus dispositivos con la misma cuenta.' = any(benefits);
-- commit;
