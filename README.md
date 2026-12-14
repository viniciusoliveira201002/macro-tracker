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
8. Execute a [migração das sessões de séries](./supabase/migrations/20261204103000_training_set_sessions.sql) para registrar cada série com repetições e carga próprias.
9. Execute a [migração do catálogo de exercícios](./supabase/migrations/20261214120000_exercise_catalog.sql). Ela cria a tabela `exercises`, cadastra automaticamente os nomes já usados (ignorando diferenças de maiúsculas/espaços) e liga os registros antigos a eles.
10. Execute a [migração da panturrilha](./supabase/migrations/20261214130000_add_calf_measurement.sql) para registrar a circunferência da panturrilha na aba Medidas.
11. Crie a primeira conta pelo formulário da aplicação. O primeiro login associa os registros antigos de metas e refeições sem proprietário a essa conta. Isso pressupõe que os dados antigos pertencem somente a você.
12. Se a confirmação de e-mail estiver habilitada no Supabase, confirme o endereço antes de entrar.
13. Execute `npm run dev`.

A migração move os registros pessoais para acesso autenticado e aplica políticas RLS por usuário. Alimentos e templates continuam sendo um catálogo compartilhado entre usuários autenticados.

## Cálculo das metas

O perfil usa a equação Mifflin–St Jeor para estimar a TMB, multiplica pelo fator de atividade para estimar o TDEE e aplica o objetivo selecionado: manutenção, TDEE - 15% ou TDEE + 10%. As metas padrão de macros são proteína a 1,8 g/kg e gordura a 0,8 g/kg; carboidratos completam as calorias. Cada nova pesagem cria um snapshot de metas. Elas também podem ser ajustadas manualmente na aba Refeições.

O acompanhamento de água começa com uma meta configurável de 5.000 ml/dia. O painel Visão geral cobre períodos de 7, 30, 90 ou 180 dias, em três seções: Treino (séries, volume, dias treinados e cardio por semana; séries semanais por grupo muscular comparadas à meta e à faixa de 10–20 séries; variação do 1RM estimado por exercício; recordes), Corpo (evolução de peso e circunferências; variação das medidas no período) e Nutrição (calorias e meta, proteína por kg de peso com a faixa de 1,6–2,2 g/kg, macros e água). A aba Relatórios gera um relatório do período escolhido (atalhos ou datas personalizadas) com as seções selecionadas e exporta em PDF (pela impressão do navegador), CSV para Excel (separador ";" e vírgula decimal) ou JSON, além de copiar um resumo em texto. Em Refeições, "Nova Refeição" monta uma ocasião com vários alimentos sem precisar de um template. Refeições antigas são agrupadas por data, rótulo e timestamp; registros novos usam um identificador por ocasião, para que repetições fiquem separadas.

Na aba Treino, configure metas semanais de séries por subgrupo muscular e de frequência e duração do cardio. Cada série de exercício é registrada individualmente com suas próprias repetições e carga, podendo lançar várias séries de uma vez; registros antigos agrupados continuam visíveis e contam normalmente no progresso semanal. As sessões da semana mostram também o registro anterior do mesmo exercício para comparação. Os exercícios ficam em um catálogo próprio: ao registrar, escolha um exercício cadastrado (o grupo muscular vem dele e é possível repetir as séries do último treino) ou cadastre um novo — a tela avisa quando já existe um nome parecido. Em "Meus exercícios" dá para renomear, reclassificar ou mesclar duplicados (os registros passam para o exercício escolhido). O painel "Progressão de carga" mostra, por exercício, a maior carga e o 1RM estimado (Epley) de cada sessão. O atlas muscular mantém Corpo Inteiro como vista padrão e oferece subcenas regionais isoladas para cada grupo. É possível buscar e filtrar músculos/camadas, selecionar regiões no modelo para drill-down, alternar vistas, ajustar opacidade, isolar músculos e simular contrações. As faixas de volume, descrições anatômicas e sugestões de treino são referências didáticas gerais, não recomendações clínicas. Registros anteriores à migração de subgrupos continuam associados ao grupo original, pois não há como inferir seus subgrupos retroativamente.

Esses valores são estimativas gerais, não recomendações clínicas.
