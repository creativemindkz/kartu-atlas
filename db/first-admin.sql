-- Замените значение в кавычках на UUID своей учётной записи из Authentication → Users.
do $$
declare first_user uuid := 'ВСТАВЬТЕ_UUID';
begin
  lock table atlas.accounts in exclusive mode;
  if exists(select from atlas.accounts) then raise exception 'Администратор уже назначен'; end if;
  insert into atlas.accounts(id,label,level)
    select id,'Администратор кафедры','admin' from auth.users
    where id=first_user and email_confirmed_at is not null and deleted_at is null;
  if not found then raise exception 'Проверьте UUID и подтверждение учётной записи'; end if;
end $$;
