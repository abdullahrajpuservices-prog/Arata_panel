insert into public.settings (key, value)
values
  (
    'visitor_visibility',
    '{"roster": true, "stats": true, "leaderboard": true, "results": false, "wars": false, "achievements": false, "discordTags": false, "notes": false}'::jsonb
  ),
  ('stat_axis_max', '8'::jsonb)
on conflict (key) do nothing;

insert into public.stats_library (name, description)
values
  ('Adaptability', 'Adjusting tempo and spacing across matchups'),
  ('IQ', 'Macro decisions, cooldown tracking, and reads'),
  ('Battle IQ', 'Mid-exchange decision speed under pressure'),
  ('Weave', 'Evasive spacing and counter-timing'),
  ('Mix Up', 'Offense variation and feint layering'),
  ('Movement', 'Positioning, dashes, and angle control'),
  ('Team Fight', 'Peel, focus fire, and war coordination')
on conflict (lower(name)) do nothing;

insert into public.stat_sets (name, stat_ids, scale_min, scale_max)
select
  'Ishin Core',
  array(
    select id
    from public.stats_library
    where name in ('Adaptability', 'IQ', 'Battle IQ', 'Weave', 'Mix Up', 'Movement', 'Team Fight')
    order by array_position(
      array['Adaptability', 'IQ', 'Battle IQ', 'Weave', 'Mix Up', 'Movement', 'Team Fight'],
      name
    )
  ),
  0,
  100
on conflict (name) do nothing;

insert into public.roles (name, color, icon, position, permissions)
values
  ('Leader', '#FFC400', 'crown', 0, array['edit_members', 'edit_stats', 'edit_results', 'manage_roles', 'manage_quizzes', 'view_logs']),
  ('Co-Leader', '#E3151A', 'swords', 1, array['edit_members', 'edit_stats', 'edit_results', 'manage_roles', 'manage_quizzes', 'view_logs']),
  ('Officer', '#FF4A4D', 'shield', 2, array['edit_members', 'edit_stats', 'edit_results', 'manage_quizzes']),
  ('Elite', '#F2EFE8', 'flame', 3, array['edit_stats']),
  ('Member', '#C9C9CE', 'user', 4, array[]::text[]),
  ('Recruit', '#9A9AA4', 'sparkles', 5, array[]::text[])
on conflict (name) do nothing;

insert into public.result_fields (name, field_type, unit, min_value, target_value, max_value, direction, weight, active, period_scope, options)
values
  ('Fights won', 'number', 'wins', 0, 20, 50, 'higher_better', 1.5, true, 'weekly', '[]'::jsonb),
  ('Fights lost', 'number', 'losses', 0, 0, 20, 'lower_better', 1.0, true, 'weekly', '[]'::jsonb),
  ('Wars joined', 'number', 'wars', 0, 4, 10, 'higher_better', 1.2, true, 'weekly', '[]'::jsonb),
  ('Wars won', 'number', 'wars', 0, 3, 10, 'higher_better', 1.5, true, 'weekly', '[]'::jsonb),
  ('Discord response time', 'duration', 'min', 0, 10, 120, 'lower_better', 0.8, true, 'weekly', '[]'::jsonb),
  ('Attendance', 'number', '%', 0, 90, 100, 'higher_better', 1.5, true, 'weekly', '[]'::jsonb),
  ('Training sessions', 'number', 'sessions', 0, 3, 10, 'higher_better', 1.0, true, 'weekly', '[]'::jsonb),
  ('Events joined', 'number', 'events', 0, 2, 10, 'higher_better', 1.0, true, 'weekly', '[]'::jsonb),
  ('Activity days per week', 'number', 'days', 0, 5, 7, 'higher_better', 1.0, true, 'weekly', '[]'::jsonb),
  ('Conduct rating', 'rating', 'pts', 1, 5, 5, 'higher_better', 1.2, true, 'weekly', '[]'::jsonb),
  ('Mentored a recruit', 'boolean', '', 0, 1, 1, 'higher_better', 0.6, true, 'weekly', '[]'::jsonb)
on conflict (name) do nothing;

insert into public.grade_config (name, bands)
values (
  'default',
  '[{"grade":"S","minScore":90},{"grade":"A","minScore":75},{"grade":"B","minScore":60},{"grade":"C","minScore":40},{"grade":"D","minScore":0}]'::jsonb
)
on conflict (name) do nothing;

insert into public.achievements (slug, name, description, rule, badge_variant)
values
  ('first-victory', 'First Victory', 'Win at least 1 recorded clan war.', '{"kind":"wars_won","threshold":1}'::jsonb, 'crimson'),
  ('ten-wars', 'Ten Wars', 'Participate in 10 clan wars.', '{"kind":"wars_joined","threshold":10}'::jsonb, 'gold'),
  ('fast-responder', 'Fast Responder', 'Respond within 15 minutes on average in a period.', '{"kind":"result_field","fieldName":"Discord response time","operator":"lte","threshold":15}'::jsonb, 'bone'),
  ('iron-attendance', 'Iron Attendance', 'Maintain 90% or higher attendance in a period.', '{"kind":"result_field","fieldName":"Attendance","operator":"gte","threshold":90}'::jsonb, 'crimson'),
  ('s-rank-sovereign', 'S-Rank Sovereign', 'Achieve an S rank score of 90 or above in a period.', '{"kind":"grade_min","minScore":90}'::jsonb, 'gold')
on conflict (slug) do nothing;
