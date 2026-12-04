# Controle de Macros

Aplicação React/Vite para registrar refeições, acompanhar peso e medidas corporais e estimar metas nutricionais.

## Configuração

1. Defina `VITE_SUPABASE_URL` com a URL raiz do projeto Supabase e `VITE_SUPABASE_ANON_KEY` com a chave pública do projeto em `.env`.
2. Execute o SQL de [migração](./supabase/migrations/20261202170000_body_metrics_auth.sql) no SQL Editor do Supabase **antes de criar a conta da aplicação**.
3. Execute também a [migração de hidratação e ocasiões de refeição](./supabase/migrations/20261202190000_hydration_and_meal_instances.sql).
4. Execute a [migração do módulo de treino](./supabase/migrations/20261202193000_training_module.sql) no SQL Editor.
5. Execute também a [migração do grupo muscular pescoço](./supabase/migrations/20261202194500_add_neck_muscle.sql).
6. Execute também a [migração do grupo muscular antebraço](./supabase/migrations/20261202195000_add_forearm_muscle.sql).
7. Execute a [migração dos subgrupos musculares](./supabase/migrations/20261203183000_muscle_subgroups.sql) para habilitar o registro e as metas por subgrupo.
8. Crie a primeira conta pelo formulário da aplicação. O primeiro login associa os registros antigos de metas e refeições sem proprietário a essa conta. Isso pressupõe que os dados antigos pertencem somente a você.
9. Se a confirmação de e-mail estiver habilitada no Supabase, confirme o endereço antes de entrar.
10. Execute `npm run dev`.

A migração move os registros pessoais para acesso autenticado e aplica políticas RLS por usuário. Alimentos e templates continuam sendo um catálogo compartilhado entre usuários autenticados.

## Cálculo das metas

O perfil usa a equação Mifflin–St Jeor para estimar a TMB, multiplica pelo fator de atividade para estimar o TDEE e aplica o objetivo selecionado: manutenção, TDEE - 15% ou TDEE + 10%. As metas padrão de macros são proteína a 1,8 g/kg e gordura a 0,8 g/kg; carboidratos completam as calorias. Cada nova pesagem cria um snapshot de metas. Elas também podem ser ajustadas manualmente na aba Refeições.

O acompanhamento de água começa com uma meta configurável de 5.000 ml/dia. O painel Visão geral compara água e metas, consumo calórico, macros e medidas em períodos de 7, 30 ou 90 dias. Refeições antigas são agrupadas por data, rótulo e timestamp; registros novos usam um identificador por ocasião, para que repetições fiquem separadas.

Na aba Treino, configure metas semanais de séries por subgrupo muscular e de frequência e duração total do cardio. Registre exercícios com séries, repetições e carga, ou sessões de cardio com duração; o progresso é contabilizado de segunda a domingo, e os treinos da semana mostram também o registro anterior do mesmo exercício para comparação. O atlas muscular mantém Corpo Inteiro como vista padrão e oferece subcenas regionais isoladas para cada grupo. É possível buscar e filtrar músculos/camadas, selecionar regiões no modelo para drill-down, alternar vistas, ajustar opacidade, isolar músculos e simular contrações. As faixas de volume, descrições anatômicas e sugestões de treino são referências didáticas gerais, não recomendações clínicas. Registros anteriores à migração continuam associados ao grupo original, pois não há como inferir seus subgrupos retroativamente.

Esses valores são estimativas gerais, não recomendações clínicas.
