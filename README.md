<div align="center">

<img src="apps/desktop/build/icon.png" width="112" alt="Ícone do Rumo">

# Rumo

**Tarefas com calendário, para o Mac e para o iPhone.**
Uma app de tarefas calma e rápida, que sincroniza entre os dois e funciona sem rede.

<br>

[![Último commit](https://img.shields.io/github/last-commit/Litone11/rumo?label=%C3%BAltimo%20commit&style=flat-square)](https://github.com/Litone11/rumo/commits/main)
[![Commits por mês](https://img.shields.io/github/commit-activity/m/Litone11/rumo?label=commits%2Fm%C3%AAs&style=flat-square)](https://github.com/Litone11/rumo/pulse)
[![Linguagem principal](https://img.shields.io/github/languages/top/Litone11/rumo?style=flat-square)](https://github.com/Litone11/rumo)
[![Tamanho do código](https://img.shields.io/github/languages/code-size/Litone11/rumo?label=c%C3%B3digo&style=flat-square)](https://github.com/Litone11/rumo)
[![Estrelas](https://img.shields.io/github/stars/Litone11/rumo?label=estrelas&style=flat-square)](https://github.com/Litone11/rumo/stargazers)
[![Licença](https://img.shields.io/github/license/Litone11/rumo?label=licen%C3%A7a&style=flat-square)](LICENSE)

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![Electron](https://img.shields.io/badge/Electron-47848F?style=flat-square&logo=electron&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-000020?style=flat-square&logo=expo&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-DD2C00?style=flat-square&logo=firebase&logoColor=white)
![macOS](https://img.shields.io/badge/macOS-000000?style=flat-square&logo=apple&logoColor=white)
![iOS](https://img.shields.io/badge/iOS-000000?style=flat-square&logo=ios&logoColor=white)

<br>

![O Today do Rumo, com uma tarefa aberta](docs/imagens/hoje.png)

</div>

O Rumo arruma as tarefas em **áreas** (contínuas) e **projetos** (com fim à
vista), e junta-lhes um calendário. Os dados vivem no Firebase: cada leitura e
escrita passa primeiro por uma cópia local, por isso a app abre logo, funciona
offline e sincroniza em tempo real entre o Mac e o iPhone quando volta a haver
rede.

## O que faz

- **Inbox, Today e Upcoming** — o que ainda não foi arrumado, o que se decidiu
  fazer hoje e o que vem aí, dia a dia.
- **Anytime e Someday** — o que pode ser feito a qualquer altura e o que fica
  para um dia, sem data.
- **Calendário** — os meses seguidos, a deslizar, e uma semana com horas, onde
  cada tarefa com hora ocupa o tempo que dura.
- **Áreas e projetos** — cada um com a sua cor ou emoji; os projetos têm
  secções e um anel que se vai enchendo à medida que as tarefas ficam feitas.
- **Tarefas a sério** — notas, checklists, prazos e repetições (todos os dias,
  semanas, meses ou anos, contadas da data ou de quando se concluiu).
- **Datas escritas à mão** — "amanhã 18h", "sexta", "3/12", "next week" ou
  "in 3 days": percebe português e inglês, com hora e repetição.
- **Logbook e Trash** — o registo do que se fez e o lixo, para recuperar o que
  se apagou.
- **Arrastar e largar** — tarefas entre listas e para a barra lateral; áreas e
  projetos para os reordenar.

| | |
|---|---|
| ![O calendário](docs/imagens/calendario.png) | ![Um projeto com secções](docs/imagens/projeto.png) |

### Atalhos (Mac)

| Atalho | Faz |
|---|---|
| `⌘N` | Nova tarefa |
| `⌘F` | Procurar |
| `Enter` | No título, guarda a tarefa; na checklist, abre o passo seguinte |
| `⌫` | Num passo vazio da checklist, apaga-o |
| `⌘Enter` | Guarda e fecha a tarefa |
| `Esc` | Fecha |

## Stack

- **Monorepo com npm workspaces** — a lógica (modelo de dados, datas,
  repetições, listas e acesso ao Firestore) vive em
  [`packages/core`](packages/core) e é a mesma no Mac e no iPhone.
- **Mac** — [`apps/desktop`](apps/desktop): React + Vite numa janela do
  Electron, com o menu nativo em português.
- **iPhone** — [`apps/mobile`](apps/mobile): Expo + Expo Router, com o vidro
  do iOS na barra de ações.
- **Firebase** — login com email e Cloud Firestore com cache local
  persistente. As regras estão em [`firestore.rules`](firestore.rules): cada
  utilizador só vê e altera o que é seu.

## Desenvolvimento

```sh
npm install
```

**Com os emuladores locais** (sem conta Firebase; precisa de Java):

```sh
npm run emulators
VITE_FIREBASE_EMULATORS=true VITE_FIREBASE_PROJECT_ID=demo-rumo npm run dev
```

**Com um projeto Firebase próprio** — criar o projeto, ligar o login com
*Email/Password* e o *Cloud Firestore*, e acrescentar uma app Web. Depois:

```sh
cp apps/desktop/.env.example apps/desktop/.env.local   # e preencher com a config da app Web
cp apps/mobile/.env.example apps/mobile/.env.local
npx firebase use --add
npm run deploy:rules
```

| Comando | Faz |
|---|---|
| `npm run dev` | Abre a app do Mac em desenvolvimento (Vite + Electron) |
| `npm run mobile` | Arranca o Expo para a app do iPhone |
| `npm run emulators` | Liga os emuladores do Auth e do Firestore |
| `npm run deploy:rules` | Publica as regras do Firestore |

### Estrutura

- `packages/core/src/` — tipos, datas, `parseWhen` (as datas escritas à mão),
  repetições, seleção das listas e a ligação ao Firestore.
- `apps/desktop/electron/` — o processo principal e o menu nativo.
- `apps/desktop/src/components/` — barra lateral, listas, editor de tarefas,
  seletores de data e o calendário.
- `apps/mobile/src/app/` — os ecrãs (rotas do Expo Router).
- `apps/mobile/src/components/` — listas, editor, folhas e a barra de vidro.

## Publicar

- **Mac** — `npm run package` gera um `.dmg` e um `.zip` universais em
  `apps/desktop/release/`. A app não é assinada nem notarizada: na primeira
  vez, abrir com clique direito → **Abrir**.
- **iPhone** — `npx expo run:ios` dentro de `apps/mobile`, ou uma build no
  EAS.

## Licença

[MIT](LICENSE) © 2026 Luís Martins

O design é inspirado no [Things](https://culturedcode.com/things/). O Rumo é
um projeto independente, sem ligação à Cultured Code. Things é uma marca da
Cultured Code GmbH & Co. KG.
