# login social (google e facebook)

o app já está pronto: os botões aparecem em **entrar** e **criar**, abrem o navegador do sistema e voltam pro app com a sessão.

**status atual (27/11):** google **configurado e ativo** no projeto (client id/secret cadastrados, redirect urls ok). facebook **pendente**. confirmação de email **desligada** (cadastro entra direto).

## o que o app usa

- redirect do app: `nocorre://auth-callback`
- callback do supabase: `https://svyuxvipbblkeiqdmhgg.supabase.co/auth/v1/callback`
- site url: `https://no-corre.app`
- fluxo: PKCE, sessão persistida no AsyncStorage

## 1. supabase (já feito)

**Authentication → URL Configuration**

- **Site URL**: `https://no-corre.app`
- **Redirect URLs**: `nocorre://auth-callback` e `nocorre://**`

## 2. google (já feito)

client id `880214500402-8psrlund5v4p301rmmua6tt390fcdtcf.apps.googleusercontent.com` (tipo **Web application**), redirect `https://svyuxvipbblkeiqdmhgg.supabase.co/auth/v1/callback`.

se um dia trocar: **Credentials → OAuth client ID → Web application**, copia id + secret e cola em **Authentication → Providers → Google**.

falta só conferir em **Google Auth Platform → Audience**: ou adiciona seu email em **Test users**, ou clica **Publish app**. em Testing só os test users entram (dá "access blocked" pros outros).

## 3. facebook (10 min)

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

## 4. testar

1. instala o apk novo (o ícone do app também muda — pode ser preciso desinstalar o antigo pra limpar o cache do launcher).
2. **entrar → Continuar com Google** → escolhe a conta → deve voltar sozinho pro app, já no painel.
3. confere em **supabase → Authentication → Users**: o usuário novo aparece com provider `google` ou `facebook`.

se aparecer **"access blocked / acesso bloqueado"** na tela do google, é o app em Testing sem o seu email em **Test users** — ajusta em Google Auth Platform → Audience.

## se der erro

| mensagem | causa |
| --- | --- |
| `esse login ainda não está ativado` | provedor não habilitado no supabase, ou client id/secret errado |
| `redirect_uri_mismatch` | a URI no google não é exatamente o callback do supabase |
| volta pro app mas não loga | falta `nocorre://auth-callback` nas Redirect URLs do supabase |
| `URL Blocked` no facebook | URI de redirect não cadastrada, ou app ainda em Development |
| `access_denied` | você cancelou a tela de consentimento |

## observações

- **apple**: dá pra adicionar depois, mas exige conta Apple Developer (US$ 99/ano) e só faz sentido no iOS. o código já aceita só `google` e `facebook`.
- **web**: os botões aparecem mas respondem "login social só no app instalado". é de propósito, o fluxo nativo é via custom tab.
- **email e senha continuam funcionando** normalmente. a confirmação de email está **desligada** no supabase, então o cadastro entra direto (sem link). se um dia quiser exigir confirmação, o caminho é trocar o template pra `{{ .Token }}` e pedir o código na tela de criar conta.
- quem entra pelo google não tem senha local; pra definir uma, usa o "esqueci a senha".
- depois de ativar os provedores **não precisa gerar outro apk**: a configuração é toda no supabase.
