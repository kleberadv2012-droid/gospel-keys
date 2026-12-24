import { buildChords, buildLine, buildOpen, buildRun, buildVoicings, c, oct, upAndDown, type ChordSpec, type Exercise, type VoicingSpec } from './builders'

/** Temas além dos quatro módulos originais. Todos passam pelos mesmos testes nas 12 tonalidades. */

const ii = c('2', 'm7(9)'), V = c('5', '7(9,13)'), I = c('1', '7M(9)')
const two = (specs: Omit<VoicingSpec, 'beat' | 'dur'>[], each = 2): VoicingSpec[] => specs.map((s, i) => ({ ...s, beat: i * each, dur: each }))

/** Quatro inversões drop 2, subindo: baixo na 5ª, 7ª, 1 e 3ª. */
function drop2(quality: string, third: string, seventh: string, at: [number, number, number, number]) {
  const inv: [string, string, string, string][] = [
    ['5', '1', third, seventh], [seventh, third, '5', '1'], ['1', '5', seventh, third], [third, seventh, '1', '5'],
  ]
  return two(inv.map((v, i) => split(c('1', quality, v[0] === '1' ? undefined : v[0]), at[i], v)))
}
/** Voz grave na esquerda, três de cima na direita. */
function split(chord: ChordSpec, at: number, v: string[]): Omit<VoicingSpec, 'beat' | 'dur'> {
  return { chord, l: [at, v[0]], r: [at + up(v[0], v[1]), ...v.slice(1)] }
}
const SEMIS: Record<string, number> = { '1': 0, b3: 3, '3': 4, b5: 6, '5': 7, '6': 9, bb7: 9, b7: 10, '7': 11, '9': 2, '13': 9 }
const up = (a: string, b: string) => (SEMIS[b] - SEMIS[a] + 12) % 12

const six = c('1', '6'), dim = c('7', 'dim7')
const triad = (q: string, t: string) => two([
  { at: 0, v: ['1', t, '5'] }, { at: SEMIS[t], v: [t, '5', '1'] }, { at: 7, v: ['5', '1', t] }, { at: 12, v: ['1', t, '5'] },
].map(({ at, v }): Omit<VoicingSpec, 'beat' | 'dur'> => ({ chord: c('1', q, v[0] === '1' ? undefined : v[0]), l: [at, ...v], r: [at + 12, ...v] })))

const MODES: [id: string, name: string, scale: string, major: boolean, hint: string][] = [
  ['jonio', 'Jônio', '1 2 3 4 5 6 7', true, 'É a escala maior. Sobre o I7M, use a 4ª só de passagem.'],
  ['dorico', 'Dórico', '1 2 b3 4 5 6 b7', false, 'Menor com 6ª maior, a nota que o distingue do eólio. É o modo do IIm7.'],
  ['frigio', 'Frígio', '1 b2 b3 4 5 b6 b7', false, 'Menor com b2, a nota característica. É o modo do IIIm7.'],
  ['lidio', 'Lídio', '1 2 3 #4 5 6 7', true, 'Maior com #4, a nota característica. É o modo do IV7M.'],
  ['mixolidio', 'Mixolídio', '1 2 3 4 5 6 b7', true, 'Maior com b7. É o modo do V7 e a base de muito gospel sobre acorde dominante.'],
  ['eolio', 'Eólio', '1 2 b3 4 5 b6 b7', false, 'É a escala menor natural. A b6 é o que muda em relação ao dórico.'],
  ['locrio', 'Lócrio', '1 b2 b3 4 b5 b6 b7', false, 'Tem b2 e b5. É o modo do VIIm7(b5).'],
]

const walk = (chord: ChordSpec, beat: number, line: [number, string][], rh: [number, ...string[]]): VoicingSpec[] => [
  { beat, dur: 1, chord, l: line[0], r: rh },
  { beat: beat + 1, dur: 1, chord, l: line[1] },
  { beat: beat + 2, dur: 0.5, chord, l: line[2] },
  { beat: beat + 2.5, dur: 0.5, chord, r: rh },
  { beat: beat + 3, dur: 1, chord, l: line[3] },
]

const upper = (quality: string, rh: string[]) => [
  { beat: 0, dur: 2, chord: c('2', 'm7'), lh: { at: 0, v: ['b7', 'b3'] }, rh: ['5', 'b7', 'b3'] },
  { beat: 2, dur: 2, chord: c('5', quality), lh: { at: -1, v: ['3', 'b7'] }, rh },
  { beat: 4, dur: 4, chord: I, lh: { at: -1, v: ['7', '3'] }, rh: ['5', '7', '9'] },
]

const base = { mode: 'major' as const }

export const THEMED: Exercise[] = [
  /* ---------------- Campo harmônico e inversões ---------------- */
  {
    ...base, id: 'inv-maior', module: 6, defaultBpm: 60, title: 'Tríade maior e inversões', formula: 'I – I/3 – I/5 – I',
    hint: 'As duas mãos tocam a mesma inversão, com uma oitava de distância.',
    build: buildVoicings(triad('', '3'), 8, 45),
  },
  {
    id: 'inv-menor', module: 6, mode: 'minor', defaultBpm: 60, title: 'Tríade menor e inversões', formula: 'Im – Im/b3 – Im/5 – Im',
    hint: 'As duas mãos tocam a mesma inversão, com uma oitava de distância.',
    build: buildVoicings(triad('m', 'b3'), 8, 45, 'minor'),
  },
  {
    ...base, id: 'campo-tetrades', module: 6, defaultBpm: 60, title: 'Campo harmônico em tétrades', formula: 'I7M – IIm7 – IIIm7 – IV7M – V7 – VIm7 – VIIm7(b5) – I7M',
    hint: 'Fundamental na esquerda, 3-5-7 na direita. Diga o grau em voz alta: é a base da rearmonização.',
    build: buildVoicings(two(([
      ['1', '7M', 0, '3', '5', '7'], ['2', 'm7', 2, 'b3', '5', 'b7'], ['3', 'm7', 4, 'b3', '5', 'b7'], ['4', '7M', 5, '3', '5', '7'],
      ['5', '7', 7, '3', '5', 'b7'], ['6', 'm7', 9, 'b3', '5', 'b7'], ['7', 'm7(b5)', 11, 'b3', 'b5', 'b7'], ['1', '7M', 12, '3', '5', '7'],
    ] as const).map(([root, q, at, t, f, s]) => ({ chord: c(root, q), l: [at, '1'], r: [at + 12 + SEMIS[t], t, f, s] }))), 16, 40),
  },

  /* ---------------- Drop 2 ---------------- */
  {
    ...base, id: 'drop2-7m', module: 7, defaultBpm: 54, title: 'Drop 2: acorde 7M', formula: '5-1-3-7, 7-3-5-1, 1-5-7-3, 3-7-1-5',
    hint: 'Drop 2 é o acorde fechado com a segunda voz de cima levada uma oitava abaixo. Voz grave na esquerda, três na direita.',
    build: buildVoicings(drop2('7M', '3', '7', [-5, -1, 0, 4]), 8, 45),
  },
  {
    id: 'drop2-m7', module: 7, mode: 'minor', defaultBpm: 54, title: 'Drop 2: acorde m7', formula: '5-1-b3-b7, b7-b3-5-1, 1-5-b7-b3, b3-b7-1-5',
    hint: 'As mesmas quatro inversões, com b3 e b7.',
    build: buildVoicings(drop2('m7', 'b3', 'b7', [-5, -2, 0, 3]), 8, 45, 'minor'),
  },
  {
    ...base, id: 'drop2-7', module: 7, defaultBpm: 54, title: 'Drop 2: acorde 7', formula: '5-1-3-b7, b7-3-5-1, 1-5-b7-3, 3-b7-1-5',
    hint: 'As mesmas quatro inversões no acorde dominante.',
    build: buildVoicings(drop2('7', '3', 'b7', [-5, -2, 0, 4]), 8, 45),
  },
  {
    ...base, id: 'drop2-251', module: 7, defaultBpm: 54, title: 'Drop 2 no 2-5-1', formula: 'IIm7(9) – V7(9,13) – I7M(9)',
    hint: 'Rootless em drop 2. A voz grave desce meio tom e fica: b7 do II vira 3ª do V e 7ª do I.',
    build: buildVoicings([
      { beat: 0, dur: 2, ...split(ii, 0, ['b7', 'b3', '5', '9']) },
      { beat: 2, dur: 2, ...split(V, -1, ['3', 'b7', '9', '13']) },
      { beat: 4, dur: 4, ...split(I, -1, ['7', '3', '5', '9']) },
    ], 8, 48),
  },
  {
    ...base, id: 'drop2-escala', module: 7, defaultBpm: 50, title: 'Escala harmonizada em drop 2', formula: 'I6 e VIIdim7 alternados sob a escala',
    hint: 'A voz de cima sobe a escala maior com a #5 de passagem. Notas do I6 levam I6; as outras levam o diminuto. Serve para harmonizar melodia de hino.',
    build: buildVoicings(two([
      split(six, -3, ['6', '3', '5', '1']), split(dim, -1, ['1', 'b5', 'bb7', 'b3']), split(six, 0, ['1', '5', '6', '3']),
      split(dim, 2, ['b3', 'bb7', '1', 'b5']), split(six, 4, ['3', '6', '1', '5']), split(dim, 5, ['b5', '1', 'b3', 'bb7']),
      split(six, 7, ['5', '1', '3', '6']), split(dim, 8, ['bb7', 'b3', 'b5', '1']), split(six, 9, ['6', '3', '5', '1']),
    ], 1), 12, 43),
  },

  /* ---------------- Modos gregos ---------------- */
  ...MODES.map(([id, name, scale, major, hint]): Exercise => ({
    id: `modo-${id}`, scale: true, module: 8, mode: major ? 'major' : 'modal', defaultBpm: 70, title: name,
    formula: `${scale.replaceAll(' ', '-')}, duas oitavas subindo e descendo`, hint: `Mão direita. ${hint}`,
    build: buildRun(upAndDown(scale.split(' '), 2), 16, major ? 'major' : 'modal', { lo: 57 }),
  })),
  {
    ...base, id: 'modos-251', module: 8, defaultBpm: 70, title: 'Modos no 2-5-1', formula: 'II dórico – V mixolídio – I jônio',
    hint: 'As mesmas sete notas do tom, mas cada compasso parte de uma nota do acorde. Termina na 3ª do I.',
    build: buildLine([[c('2', 'm7'), '1 +2 +b3 +4 +5 +6 +b7 +1'], [c('5', '7'), '+b7 -6 -5 -4 -3 -2 -1 -b7'], [c('1', '7M'), '-3*4']], 12),
  },
  {
    id: 'modos-dorico-livre', module: 8, mode: 'modal', open: true, defaultBpm: 80, title: 'Improviso dórico', formula: 'Im7 parado, 4 compassos',
    hint: 'Improviso livre sobre um acorde só. Apoie frases na 6ª, a nota que dá a cor do modo.',
    build: buildOpen([0, 1, 2, 3].map(() => [c('1', 'm7'), '1 2 b3 4 5 6 b7'] as [ChordSpec, string]), 'chord', 'modal'),
  },

  /* ---------------- Improvisação ---------------- */
  {
    ...base, id: 'imp-guias', module: 9, defaultBpm: 70, title: 'Notas-guia', formula: '3ª e 7ª de cada acorde do 2-5-1',
    hint: 'Mão direita. São as notas que definem o acorde: toda frase que passa por elas soa dentro da harmonia.',
    build: buildLine([[c('2', 'm7'), 'b3*4 +b7*4'], [c('5', '7'), '-3*4 -b7*4'], [c('1', '7M'), '-3*4 +7*4']], 12),
  },
  {
    ...base, id: 'imp-arpejos', module: 9, defaultBpm: 66, title: 'Arpejos 3-5-7-9', formula: 'IIm7(9) – V7(9) – I7M(9)',
    hint: 'Mão direita. Cada acorde começa na 3ª: o ouvinte percebe a troca mesmo sem baixo.',
    build: buildLine([[ii, 'b3 +5 +b7 +9 -b7 -5 -b3 -1'], [c('5', '7(9)'), '-3 +5 +b7 +9 -b7 -5 -3 -1'], [I, '-3 +5 +7 +9 -7*4']], 12),
  },
  {
    ...base, id: 'imp-b9', module: 9, defaultBpm: 66, title: 'Frase com b9 no V7', formula: 'IIm7(9) – V7(b9) – I7M',
    hint: 'O arpejo do V sobe da 3ª até a b9, que cai na fundamental. A última nota desce meio tom para a 3ª do I.',
    build: buildLine([[ii, '1 +9 +b3 +5 +b7 -5 -b3 -1'], [c('5', '7(b9)'), '-3 +5 +b7 +b9 -1 -b7 -5 +b7'], [c('1', '7M'), '-3*4']], 12),
  },
  {
    ...base, id: 'imp-aproximacao', module: 9, defaultBpm: 66, title: 'Aproximação cromática', formula: 'Nota de cima, meio tom abaixo, alvo',
    hint: 'Cerca a 1, a 3 e a 5 do acorde antes de pousar. O alvo cai sempre no tempo.',
    build: buildLine([[c('1', '7M'), '9 -7 +1*2 +4 -#9 +3*2 +6 -#11 +5*2 +9 -7 +1*4']], 12),
  },
  {
    ...base, id: 'imp-blues-maior', module: 9, defaultBpm: 70, title: 'Frase de blues maior', formula: '1-2-b3-3-5-6-1 e volta',
    hint: 'A b3 resolve na 3 na subida: é o som gospel. Toque a b3 leve.',
    build: buildLine([[c('1', '7'), '1 +9 +b3 +3 +5 +6 +1 -6 -5 -3 -b3 -9 -1*4']], 8),
  },
  {
    ...base, id: 'imp-livre-251', module: 9, open: true, defaultBpm: 80, title: 'Improviso livre no 2-5-1', formula: 'IIm7 – V7 – I7M – I7M',
    hint: 'Crie sua frase. Tente pousar na 3ª ou na 7ª a cada troca de acorde.',
    build: buildOpen([[c('2', 'm7'), '1 2 b3 4 5 6 b7'], [c('5', '7'), '1 2 3 4 5 6 b7'], [c('1', '7M'), '1 2 3 4 5 6 7'], [c('1', '7M'), '1 2 3 4 5 6 7']], 'chord'),
  },
  {
    ...base, id: 'imp-livre-blues', module: 9, open: true, defaultBpm: 90, title: 'Improviso livre blues', formula: 'I7 – IV7 – I7 – V7',
    hint: 'Blues maior e menor misturados. Os graus do modelo são os da tonalidade, não os de cada acorde. No IV7, troque a 3 pela b3.',
    build: buildOpen([
      [c('1', '7'), '1 2 b3 3 4 b5 5 6 b7'], [c('4', '7'), '1 2 b3 4 b5 5 6 b7'], [c('1', '7'), '1 2 b3 3 4 b5 5 6 b7'], [c('5', '7'), '1 2 b3 4 5 6 b7 7'],
    ], 'key'),
  },

  /* ---------------- Hammond ---------------- */
  {
    ...base, id: 'ham-baixo', module: 10, defaultBpm: 66, title: 'Baixo andando na esquerda', formula: 'IIm7(9) – V7(9,13) – I7M(9)',
    hint: 'A esquerda faz o papel do pedal, andando sem parar. Em colcheias, o baixo cai em cada tempo e a direita ataca no 1 e no "e" do 3. Ligue o baixo: no órgão não há sustain para esconder o corte.',
    build: buildVoicings([
      ...walk(ii, 0, [[2, '1'], [5, 'b3'], [9, '5'], [8, 'b5']], [17, 'b3', '5', 'b7', '9']),
      ...walk(V, 4, [[7, '1'], [11, '3'], [14, '5'], [13, 'b5']], [17, 'b7', '9', '3', '13']),
      { beat: 8, dur: 4, chord: I, l: [12, '1'], r: [16, '3', '5', '7', '9'] },
    ], 12, 36),
  },
  {
    ...base, id: 'ham-nota-presa', module: 10, defaultBpm: 66, title: 'Nota presa no topo', formula: 'I – I7 – IV – IVm – I sob a tônica',
    hint: 'Segure a tônica de cima do começo ao fim, com o 5º dedo, enquanto as vozes de dentro andam. O app confere o ataque, não se você a segurou.',
    build: buildVoicings([
      { beat: 0, dur: 2, chord: c('1', ''), l: [-12, '1'], r: [4, '3', '5', '1'] },
      { beat: 2, dur: 2, chord: c('1', '7'), l: [-12, '1'], r: [4, '3', 'b7'] },
      { beat: 4, dur: 2, chord: c('4', ''), l: [-7, '1'], r: [5, '1', '3'] },
      { beat: 6, dur: 2, chord: c('4', 'm'), l: [-7, '1'], r: [5, '1', 'b3'] },
      { beat: 8, dur: 4, chord: c('1', ''), l: [-12, '1'], r: [4, '3', '5'] },
    ], 12, 36),
  },
  {
    ...base, id: 'ham-sextas', melodic: true, module: 10, defaultBpm: 70, title: 'Sextas descendo', formula: 'Pares em sexta pela escala maior',
    hint: 'Mão direita. Resposta clássica de órgão entre frases do cantor. Ligue os pares trocando de dedo na tecla.',
    build: buildVoicings(([[16, '3', '1'], [14, '2', '7'], [12, '1', '6'], [11, '7', '5'], [9, '6', '4'], [7, '5', '3']] as [number, string, string][])
      .map((r, i): VoicingSpec => ({ beat: i, dur: i === 5 ? 3 : 1, chord: c('1', ''), r, label: 'notes' })), 8, 57),
  },

  /* ---------------- Rearmonização ---------------- */
  {
    ...base, id: 'rea-nota-fixa', module: 11, defaultBpm: 56, title: 'Uma nota, oito acordes', formula: 'I – VIm7 – IV7M – IIm7 – bVI7M – bVII7(9) – V7sus4(9) – I',
    hint: 'A tônica fica no topo e só a harmonia muda. É o princípio da rearmonização: que acordes aceitam esta nota da melodia?',
    build: buildVoicings(two([
      { chord: c('1', ''), l: [0, '1', '5'], r: [16, '3', '5', '1'] },
      { chord: c('6', 'm7'), l: [-3, '1', '5'], r: [16, '5', 'b7', 'b3'] },
      { chord: c('4', '7M'), l: [-7, '1', '5'], r: [16, '7', '3', '5'] },
      { chord: c('2', 'm7'), l: [2, '1', '5'], r: [17, 'b3', '5', 'b7'] },
      { chord: c('b6', '7M'), l: [-4, '1', '5'], r: [15, '5', '7', '3'] },
      { chord: c('b7', '7(9)'), l: [-2, '1', '5'], r: [14, '3', 'b7', '9'] },
      { chord: c('5', '7sus4(9)'), l: [-5, '1', '5'], r: [17, 'b7', '9', '4'] },
      { chord: c('1', ''), l: [0, '1', '5'], r: [16, '3', '5', '1'] },
    ]), 16, 36),
  },
  {
    ...base, id: 'rea-secundarias', module: 11, defaultBpm: 60, title: 'Dominantes secundários', formula: 'I – III7(b9) – VIm7 – II7 – IIm7 – V7 – I',
    hint: 'III7 prepara o VIm e II7 prepara o V. Onde a melodia permitir, troque o acorde diatônico pelo dominante dele.',
    build: buildChords([
      { beat: 0, dur: 2, chord: I, lh: { at: 0, v: oct }, rh: ['3', '5', '7', '9'] },
      { beat: 2, dur: 2, chord: c('3', '7(b9)'), lh: { at: 4, v: oct }, rh: ['3', '5', 'b7', 'b9'] },
      { beat: 4, dur: 2, chord: c('6', 'm7(9)'), lh: { at: -3, v: oct }, rh: ['b7', '9', 'b3', '5'] },
      { beat: 6, dur: 2, chord: c('2', '7(9)'), lh: { at: 2, v: oct }, rh: ['3', '5', 'b7', '9'] },
      { beat: 8, dur: 2, chord: ii, lh: { at: 2, v: oct }, rh: ['b3', '5', 'b7', '9'] },
      { beat: 10, dur: 2, chord: V, lh: { at: -5, v: oct }, rh: ['b7', '9', '3', '13'] },
      { beat: 12, dur: 4, chord: I, lh: { at: 0, v: oct }, rh: ['3', '5', '7', '9'] },
    ], 16),
  },
  {
    ...base, id: 'rea-backdoor', module: 11, defaultBpm: 60, title: 'Resolução pelo bVII7', formula: 'IVm7(9) – bVII7(9,13) – I7M(9)',
    hint: 'O "backdoor": substitui IIm7 – V7 e chega ao I por baixo, com som mais suave.',
    build: buildChords([
      { beat: 0, dur: 2, chord: c('4', 'm7(9)'), lh: { at: 5, v: oct }, rh: ['b3', '5', 'b7', '9'] },
      { beat: 2, dur: 2, chord: c('b7', '7(9,13)'), lh: { at: -2, v: oct }, rh: ['b7', '9', '3', '13'] },
      { beat: 4, dur: 4, chord: I, lh: { at: 0, v: oct }, rh: ['5', '7', '9', '3'] },
    ], 8),
  },
  {
    ...base, id: 'rea-cromatica', module: 11, defaultBpm: 60, title: 'Descida cromática de dominantes', formula: 'III7 – bIII7 – II7 – bII7 – I7M(9)',
    hint: 'III7 – VI7 – II7 – V7 com dois acordes trocados pelo substituto de trítono. A mão desce inteira em meios tons.',
    build: buildChords([
      ...['3', 'b3', '2', 'b2'].map((r, i) => ({ beat: i * 2, dur: 2, chord: c(r, '7(9,13)'), lh: { at: 4 - i, v: oct }, rh: ['b7', '9', '3', '13'] })),
      { beat: 8, dur: 4, chord: I, lh: { at: 0, v: oct }, rh: ['7', '9', '3', '5'] },
    ], 12),
  },
  {
    ...base, id: 'rea-emprestimo', module: 11, defaultBpm: 66, title: 'Final com bVI – bVII – I', formula: 'bVI(9) – bVII(9) – I(9)',
    hint: 'Acordes emprestados do tom menor no lugar do último V – I. Final grandioso de louvor.',
    build: buildChords([
      { beat: 0, dur: 2, chord: c('b6', '(9)'), lh: { at: -4, v: oct }, rh: ['9', '3', '5'] },
      { beat: 2, dur: 2, chord: c('b7', '(9)'), lh: { at: -2, v: oct }, rh: ['9', '3', '5'] },
      { beat: 4, dur: 4, chord: c('1', '(9)'), lh: { at: 0, v: oct }, rh: ['9', '3', '5'] },
    ], 8),
  },

  /* ---------------- Upper structures ---------------- */
  {
    ...base, id: 'upper-ii', module: 12, defaultBpm: 56, title: 'Tríade maior do 2º grau', formula: 'V7(9,#11,13): em C7, tríade de D',
    hint: 'Esquerda com 3ª e 7ª do V; a direita toca uma tríade maior um tom acima da fundamental.',
    build: buildChords(upper('7(9,#11,13)', ['9', '#11', '13']), 8, { loL: 47 }),
  },
  {
    ...base, id: 'upper-vi', module: 12, defaultBpm: 56, title: 'Tríade maior do 6º grau', formula: 'V7(b9,13): em C7, tríade de A',
    hint: 'Esquerda com 3ª e 7ª do V; a direita toca a tríade maior da 13ª. É o V7 gospel com b9 e 13.',
    build: buildChords(upper('7(b9,13)', ['b9', '3', '13']), 8, { loL: 47 }),
  },
  {
    ...base, id: 'upper-bvi', module: 12, defaultBpm: 56, title: 'Tríade maior do b6', formula: 'V7(#9,b13): em C7, tríade de Ab',
    hint: 'Esquerda com 3ª e 7ª do V; a direita toca a tríade da b13. Som alterado: use em chegada forte.',
    build: buildChords(upper('7(#9,b13)', ['1', '#9', 'b13']), 8, { loL: 47 }),
  },
]
