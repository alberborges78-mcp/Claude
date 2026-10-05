alter table public.order_items add column if not exists delivered_size_label text;

create or replace function public.rpc_admin_change_delivered_size(
  p_order_item_id uuid,
  p_delivered_size_label text
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item public.order_items%rowtype;
  v_is_admin boolean;
  v_size text;
begin
  select exists(
    select 1 from public.admin_profiles ap
    where ap.id = auth.uid() and ap.role = 'admin' and ap.is_active = true
  ) into v_is_admin;
  if not v_is_admin then raise exception 'Acesso negado'; end if;

  v_size := upper(btrim(coalesce(p_delivered_size_label,'')));
  if v_size = '' then raise exception 'Tamanho entregue obrigatório'; end if;
  if v_size not in ('2','4','6','8','10','12','14','16','PP','P','M','G','GG','XG','XXG','XXXG') then
    raise exception 'Tamanho entregue inválido';
  end if;

  update public.order_items
  set delivered_size_label = case when v_size = size_label then null else v_size end
  where id = p_order_item_id
  returning * into v_item;
  if not found then raise exception 'Item não encontrado'; end if;

  return jsonb_build_object(
    'id', v_item.id,
    'original_size_label', v_item.size_label,
    'delivered_size_label', v_item.delivered_size_label,
    'effective_size_label', coalesce(v_item.delivered_size_label, v_item.size_label)
  );
end;
$$;

revoke all on function public.rpc_admin_change_delivered_size(uuid,text) from public, anon;
grant execute on function public.rpc_admin_change_delivered_size(uuid,text) to authenticated;
