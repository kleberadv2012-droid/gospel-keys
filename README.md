# Gospel Keys

Exercícios técnicos de teclado no estilo gospel americano, com correção por MIDI. Roda só no seu Mac: sem servidor, sem login.

## Jeito mais simples

Abra o arquivo **Gospel Keys.html** com o Google Chrome (botão direito > Abrir com > Google Chrome). Não precisa instalar nada. O histórico desse arquivo é separado do histórico de `localhost:5180`: escolha um jeito e fique nele.

Para gerar esse arquivo de novo: `npm run build` (sai em `dist/index.html`).

## Rodar pelo Terminal

Não abra o `index.html` do projeto com dois cliques: ele só funciona com o servidor ligado.

Você precisa do Node.js 22.12 ou mais novo ([nodejs.org](https://nodejs.org)) e do Google Chrome.

```bash
npm install
npm run dev
```

Abra **http://localhost:5180** no Chrome. O Safari não tem Web MIDI.

1. Ligue o teclado por USB. Pode ser antes ou depois de abrir a página.
2. Clique em **Permitir** quando o Chrome pedir acesso ao MIDI. O nome do aparelho aparece no canto superior direito.
3. Escolha o exercício e clique em **Começar** (ou barra de espaço, que também pausa).

Sem teclado MIDI por perto, dá para clicar nas teclas da tela.

## Se algo não funcionar

| Sintoma | O que fazer |
| --- | --- |
| "MIDI bloqueado" | Clique no ícone à esquerda do endereço, libere "Dispositivos MIDI" e clique em Tentar de novo. |
| "Nenhum teclado MIDI" | Confira em *Configuração de Áudio e MIDI > Janela > Mostrar Estúdio MIDI* se o macOS vê o aparelho. Alguns cabos USB só carregam. |
| Tudo sai "atrasada" pelo mesmo valor | Ajuste "Compensação de latência". Evite fone Bluetooth. |
| "Port 5180 is already in use" | O app já está rodando em outra janela do Terminal. |

## Temas

Voicings 2-5-1, passing chords, runs, shout/drive, campo harmônico e inversões, drop 2, modos gregos, improvisação, Hammond, rearmonização e upper structures. Em **Meus exercícios**, o campo **Tema** coloca o seu exercício em um deles ou cria um tema novo.

Nos exercícios de **improviso** vale qualquer nota da escala, em qualquer oitava e tempo. O app só conta notas dentro e fora da escala: não há notas perdidas nem melhor BPM.

## Notas por tempo

Escolha a figura em **Praticar**: semínima (1), colcheias (2), semicolcheias (4) ou **Progressão**, o padrão. A progressão começa em 1 por tempo, passa a 2 e termina em 4, dividindo o tempo de cada tonalidade em três partes, sempre no fim de uma frase.

- Escalas, frases e padrões rítmicos mudam de velocidade: a menor nota passa a valer a figura.
- Nos exercícios de acordes, a figura é o ritmo das trocas: 1 acorde por tempo, 2 por tempo e, no fim, os 3 acordes do 2-5-1 num tempo só (tercina). Com 4 acordes ou mais, 4 por tempo. O último fica sustentado até o fim do compasso.
- O melhor BPM é guardado por figura. Os BPMs antigos foram para colcheias (frases) ou semínima (acordes).

## No celular

Sem teclado MIDI, o app vira metrônomo + cronômetro + modelo: não corrige. A cada minuto tocado, o BPM sobe 10 (dá para desligar em "Velocidade"). Entre as voltas há 2 compassos de contagem para você se avaliar: **Limpa** grava o BPM no histórico, com asterisco; **Errei** segura o BPM. Sem resposta, o BPM sobe e nada é gravado. Os botões -4 e +4 valem para o treino atual. No iPhone é sempre assim, porque o Safari não tem Web MIDI.

O modelo (teclas de cada mão, notas e graus) aparece em todos os exercícios, parado ou tocando.

## Colocar online

`npm run build:site` gera a pasta `docs/`, que o GitHub Pages serve (Settings > Pages > Deploy from a branch > `main` e `/docs`). Para atualizar: gere de novo, faça commit de `docs/` e envie. Quem usa só recarrega a página. A pasta também funciona em qualquer hospedagem com HTTPS.

- Depois da primeira visita, o app abre sem internet. No Chrome, dá para instalar como aplicativo pelo ícone na barra de endereço.
- O histórico fica em cada navegador e em cada endereço: não sincroniza sozinho entre aparelhos. Use **Ajustes > Backup** para levar os dados.
- Quem tiver o link abre o app, mas não vê seus dados.

## Versão preta e dourada

**Gospel Keys - Dourado.html** é o mesmo app com outro visual (`npm run dev:dourado`, `npm run build:dourado`). Abertos como arquivo no mesmo Chrome, os dois compartilham histórico e exercícios. O tema fica em `src/themes/dourado/`. Segue o modo claro ou escuro do macOS.

## Criar exercício a partir de um vídeo

Em **Meus exercícios**, cole o link do YouTube ou Instagram e salve. O app **não** extrai as notas do vídeo: abra o vídeo ao lado, clique em **Gravar notas** e toque a frase no teclado, um acorde ou nota por vez. Ajuste a duração de cada passo e informe a tonalidade original; o app transpõe para as 12.

## Como o app decide

- **Repetição limpa:** todas as notas certas, dentro da tolerância (padrão ±60 ms) e nenhuma nota a mais. Três seguidas sobem 4 BPM.
- **Melhor BPM:** só é gravado o andamento em que você fez as três repetições limpas.
- **BPM de partida:** ao entrar numa tonalidade, o app parte do melhor BPM dela. Sem histórico, usa o BPM inicial do exercício. Dá para desligar em Ajustes.
- **Cronômetro:** a contagem de 1 compasso e a pausa não gastam o tempo da tonalidade nem o da rotina, e não entram no tempo praticado.
- **Troca automática de tonalidade:** segue o ciclo de quartas quando o tempo acaba. "Começar em" avança a cada tonalidade completa, para o próximo treino continuar de onde você parou.
- **Troca manual (padrão nas escalas):** fica no mesmo tom, em voltas emendadas, até você tocar em "Ir para…". Cada volta refaz a progressão 1, 2 e 4. O BPM sobe com 3 repetições limpas ou, sem teclado MIDI, 10 BPM por minuto. O tom seguinte começa no BPM inicial ou no seu melhor.
- **Som:** o app só emite o clique do metrônomo, que bate 1, 2, 3 ou 4 vezes por tempo conforme a figura (o 1 do compasso é o mais agudo; as subdivisões, mais graves e baixas), e o aviso dos 5 segundos finais. Nenhuma nota.
- **Latência:** o horário da nota é comparado com o clique que saiu do alto-falante, usando a latência que o Chrome informa.

Os 52 exercícios de fábrica cabem em 61 teclas (C2 a C7).

## Onde ficam os dados

No `localStorage` do Chrome, para o endereço `http://localhost:5180`. Por isso a porta é fixa. O histórico **não** aparece em outro navegador, outro perfil, janela anônima ou em `127.0.0.1`, e some se você limpar os dados de navegação.

## Código

- `src/music/`: teoria e exercícios. Os temas estão em `MODULES` (`exercises.ts`); os exercícios, em `exercises.ts` e `themed.ts`.
- `src/engine/session.ts`: contagem, correção, BPM, cronômetro e rotina, sem depender do navegador.
- `src/audio/`, `src/midi/`, `src/store.ts`: Tone.js, Web MIDI e gravação.

```bash
npm test        # testes
npm run build   # verificação de tipos e build
```
