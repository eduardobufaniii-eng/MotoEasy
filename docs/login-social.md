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

## 3. facebook (10 min, precisa da sua conta Meta)

1. [developers.facebook.com](https://developers.facebook.com) → **My Apps → Create app**.
2. caso de uso: **Authenticate and request data from users with Facebook Login**; tipo **Consumer**.
3. adiciona o produto **Facebook Login** → **Settings**:
   - **Client OAuth Login**: on
   - **Web OAuth Login**: on
   - **Valid OAuth Redirect URIs**: `https://svyuxvipbblkeiqdmhgg.supabase.co/auth/v1/callback`
4. **Settings → Basic**: pega **App ID** e **App Secret**. preenche também:
   - **Privacy Policy URL** (obrigatório pra ficar Live)
   - **User data deletion** (pode ser uma URL simples explicando como pedir exclusão)
   - categoria do app
5. no supabase: **Authentication → Providers → Facebook** → ativa, cola App ID e App Secret, salva.
6. no facebook, muda **App Mode** pra **Live**. em Development só admins/testers entram.

> sem o App ID e o App Secret, o supabase responde `400` no provedor facebook — é o que acontece hoje.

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
| `access_denied` | você cancelou a tela de consentimento |

## observações

- **apple**: dá pra adicionar depois, mas exige conta Apple Developer (US$ 99/ano) e só faz sentido
  no iOS. o código já aceita só `google` e `facebook`.
- **email e senha continuam funcionando** normalmente. a confirmação de email está **desligada** no
  supabase, então o cadastro entra direto (sem link). se um dia quiser exigir confirmação, o caminho
  é trocar o template pra `{{ .Token }}` e pedir o código na tela de criar conta.
- quem entra pelo google não tem senha local; pra definir uma, usa o "esqueci a senha".
- depois de ativar os provedores **não precisa gerar outro apk**: a configuração é toda no supabase.
