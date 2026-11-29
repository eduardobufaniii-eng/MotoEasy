# Leitura automática do documento da moto

Esta função recebe o PDF ou a foto de um documento veicular (CRLV, CRV, ATPV-e,
licenciamento, IPVA, seguro), lê os dados com o Gemini e devolve RENAVAM, placa,
chassi, marca, modelo, ano, categoria, combustível, exercício e município/UF.

Ela **não guarda arquivo nenhum**: o documento é usado só na leitura e descartado.

## 1. Pegar a chave gratuita

1. Abra <https://aistudio.google.com/apikey> com uma conta Google.
2. Clique em **Create API key** e copie a chave (começa com `AIza` ou `AQ.`).
3. Não precisa de cartão de crédito. O plano gratuito tem cota diária.

## 2. Configurar o segredo no Supabase

```bash
npx supabase login
npx supabase secrets set GEMINI_API_KEY=AIza... --project-ref svyuxvipbblkeiqdmhgg
```

Opcional: fixar um modelo específico (por padrão a função escolhe o mais leve
disponível na chave, o que gasta menos cota):

```bash
npx supabase secrets set GEMINI_MODEL=gemini-2.5-flash-lite --project-ref svyuxvipbblkeiqdmhgg
```

## 3. Publicar a função

```bash
npx supabase functions deploy ler-documento --project-ref svyuxvipbblkeiqdmhgg
```

Sem a CLI: no painel do Supabase abra **Edge Functions → New function**, dê o nome
`ler-documento`, cole o conteúdo de `index.ts` e publique. Depois cadastre o
segredo em **Project Settings → Edge Functions → Secrets**.

## 4. Testar

Com o app aberto, entre em **Documentos → PDF/Galeria/Câmera**. Se aparecer
"Leitura automática ainda não está ligada", o segredo não foi salvo ou a função
não foi publicada.

Teste direto pela linha de comando (troque a chave anônima):

```bash
curl -X POST "https://svyuxvipbblkeiqdmhgg.supabase.co/functions/v1/ler-documento" \
  -H "Authorization: Bearer $ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"file":"<base64>","mime":"application/pdf"}'
```

## Custo

- PDF e foto usam o Gemini. No plano gratuito do AI Studio a leitura é gratuita
  dentro da cota diária.
- Fora da cota, a função responde "Muitas leituras em pouco tempo" e o app pede
  para tentar de novo mais tarde.
- O app nunca guarda a chave: ela fica só no segredo do Supabase.

## Privacidade

- O prompt pede apenas os dados do veículo e proíbe nome, CPF e endereço do
  proprietário.
- O arquivo não é salvo no Storage nem no banco.
