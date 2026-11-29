# login social (google e facebook)

o app abre o navegador do sistema, a pessoa escolhe a conta e volta já logada. no navegador (preview)
o fluxo também funciona: a página vai pro provedor e volta com `?code=`, que o supabase troca sozinho.

**status atual (29/11):** google **ativo** (client id/secret no supabase, redirects ok, testado no
navegador até a tela de escolher conta). facebook **pendente** — falta criar o app na Meta e colar
App ID/Secret no supabase.

## o que o app usa

- redirect do app: `nocorre://auth-callback`
- redirect do site: `http://localhost:8097` (preview) e `https://eduardobufaniii-eng.github.io/MotoEasy/**`
- callback do supabase: `https://svyuxvipbblkeiqdmhgg.supabase.co/auth/v1/callback`
- site url: `https://eduardobufaniii-eng.github.io/MotoEasy/site/`
- fluxo: PKCE; no app o código é trocado em `auth.tsx` (inclusive por deep link, se o Android
  fechar o app durante o login); no navegador quem troca é o próprio supabase

## 1. supabase (já feito)

**Authentication → URL Configuration**

- **Site URL**: `https://eduardobufaniii-eng.github.io/MotoEasy/site/`
- **Redirect URLs**:
  - `nocorre://auth-callback`
  - `nocorre://**`
  - `http://localhost:8097`
  - `http://localhost:8097/**`
  - `https://eduardobufaniii-eng.github.io/MotoEasy/**`
  - `https://no-corre.app/**` (reservado, caso o domínio seja registrado)

## 2. google (já feito)

client id `880214500402-8psrlund5v4p301rmmua6tt390fcdtcf.apps.googleusercontent.com` (tipo **Web
application**), redirect `https://svyuxvipbblkeiqdmhgg.supabase.co/auth/v1/callback`.

se um dia trocar: **Credentials → OAuth client ID → Web application**, copia id + secret e cola em
**Authentication → Providers → Google**.

falta só conferir em **Google Auth Platform → Audience**: ou adiciona seu email em **Test users**,
ou clica **Publish app**. em Testing só os test users entram (dá "access blocked" pros outros).

## 3. facebook (feito em 29/11)

app **No Corre!**, id `1462468218727854`, caso de uso **Login com o Facebook**.

o que ficou configurado na Meta (tudo em `developers.facebook.com/apps/1462468218727854`):

| campo | valor |
| --- | --- |
| URI de redirecionamento do OAuth válido | `https://svyuxvipbblkeiqdmhgg.supabase.co/auth/v1/callback` |
| Domínios do aplicativo | `svyuxvipbblkeiqdmhgg.supabase.co` |
| Plataforma Website (URL do site) | `https://eduardobufaniii-eng.github.io/MotoEasy/site/` |
| URL da Política de Privacidade | `https://eduardobufaniii-eng.github.io/MotoEasy/site/politica-de-privacidade.html` |
| Exclusão de dados do usuário | a mesma URL |
| Categoria | Utilitários e produtividade |
| Ícone | `assets/icon.png` (1024 × 1024) |

no supabase: **Authentication → Providers → Facebook** ativo com o App ID e a App Secret.

**atenção nas três armadilhas que travaram o login:**

1. **Domínios do aplicativo** precisam ter `svyuxvipbblkeiqdmhgg.supabase.co`, senão o Facebook
   responde "O domínio dessa URL não está incluído nos domínios do app" antes de qualquer login.
   `localhost` **não é aceito** nesse campo (a Meta exige domínio de nível superior).
2. a permissão **`email`** precisa ser adicionada em **Casos de uso → Personalizar → Permissões e
   recursos → email → Adicionar**. sem ela o diálogo falha com "Invalid Scopes: email".
3. a lista **URIs de redirecionamento do OAuth válidos** fica em **Casos de uso → Personalizar →
   Configurações**, não em Configurações → Básico. salvar em Básico não mexe nela.

### publicar (pendente)

o botão **Publicar** está bloqueado pedindo **Verificação da empresa**
(`developers.facebook.com/apps/1462468218727854/go_live`). enquanto isso o app fica em
**Desenvolvimento** e só entra quem está em **Usuários de teste** (o dono já entra como admin).

a permissão `email` também aparece como "Pronto para teste": para o público geral ela passa por
**Análise do app**. o `public_profile` é liberado automaticamente.

> o login por email/senha e o Google não dependem disso e já funcionam para todos.

## 4. testar

1. **no navegador**: `npm run web` → **entrar → Continuar com Google** → escolhe a conta → volta
   pro painel.
2. **no app**: instala o apk novo e repete. o login volta sozinho pro painel.
3. confere em **supabase → Authentication → Users**: o usuário novo aparece com provider `google`
   ou `facebook`.

se aparecer **"access blocked / acesso bloqueado"** na tela do google, é o app em Testing sem o seu
email em **Test users** — ajusta em Google Auth Platform → Audience.

## se der erro

| mensagem | causa |
| --- | --- |
| `esse login ainda não está ativado` | provedor não habilitado no supabase, ou client id/secret errado |
| `redirect_uri_mismatch` | a URI no google não é exatamente o callback do supabase |
| `redirect url not allowed` | falta a URL nas Redirect URLs do supabase |
| volta pro app mas não loga | falta `nocorre://auth-callback` nas Redirect URLs do supabase |
| `URL Blocked` no facebook | URI de redirect não cadastrada, ou app ainda em Development |
| `O domínio dessa URL não está incluído nos domínios do app` | falta o domínio do callback em **Domínios do aplicativo** |
| `Invalid Scopes: email` | falta adicionar a permissão `email` no caso de uso de login |
| `access_denied` | você cancelou a tela de consentimento |

## observações

- **apple**: dá pra adicionar depois, mas exige conta Apple Developer (US$ 99/ano) e só faz sentido
  no iOS. o código já aceita só `google` e `facebook`.
- **email e senha continuam funcionando** normalmente. a confirmação de email está **desligada** no
  supabase, então o cadastro entra direto (sem link). se um dia quiser exigir confirmação, o caminho
  é trocar o template pra `{{ .Token }}` e pedir o código na tela de criar conta.
- quem entra pelo google não tem senha local; pra definir uma, usa o "esqueci a senha".
- depois de ativar os provedores **não precisa gerar outro apk**: a configuração é toda no supabase.
