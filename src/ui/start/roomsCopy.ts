// Rooms text (v10), one catalogue per language, separate from copy.ts so the v8 and v9 catalogues stay as they are.
// English and Traditional Chinese are written for this page; the other five sets are machine-translated and have
// not been reviewed by native speakers. MIPS mnemonics and register names are not translated. Sentences that depend
// on a count are chosen by the count (1 or not 1), never by the plural category, because zh, ja, ko and vi have one.
import { registerName } from '../../core/isa';
import { format, formatNumber, getLang, type Lang, type Params } from '../i18n';
import { sT } from './copy';
import type { AnswerView, Evaluation, Place, Reason, RoomId } from './rooms';

export const ROOM_KEYS = [
  'room.title', 'room.name.1', 'room.name.2', 'room.name.3', 'room.hero.title', 'room.hero.lead',
  'room.careful', 'room.state.haunted', 'room.state.possessed', 'room.state.clear', 'room.cleared', 'room.gone',
  'room.left', 'room.haunted.one', 'room.haunted.other', 'why.needs', 'why.others.one', 'why.others.other',
  'why.value.reg', 'why.value.mem', 'place.mem', 'place.memAt', 'tile.ticks', 'tile.ghosts',
  'tile.answer.ok', 'tile.answer.bad', 'room.up', 'room.down', 'room.select', 'room.moveGroup',
  'room.scoreHeading', 'room.undo', 'room.reset', 'room.next.2', 'room.next.3', 'room.waits',
  'room.mark.early', 'room.mark.late', 'room.listHeading', 'room.statusHeading', 'room.listNote', 'cap2.1',
  'cap2.2', 'cap2.3', 'cap2.4', 'cap2.5', 'cap2.6', 'cap3.1',
  'cap3.2', 'cap3.3', 'cap3.4', 'cap3.5', 'cap3.6',
] as const;
export type RoomKey = (typeof ROOM_KEYS)[number];
type Catalog = Readonly<Record<RoomKey, string>>;

const en: Catalog = {
  'room.title': 'Room {n} of 3: {name}',
  'room.name.1': 'One ghost',
  'room.name.2': 'Two ghosts',
  'room.name.3': 'The trap',
  'room.hero.title': 'A program can be fast and wrong.',
  'room.hero.lead': 'Move lines until no ghost is left and the answer is still right.',
  'room.careful': 'Careful: the nearest line is not always the right one.',
  'room.state.haunted': 'Haunted',
  'room.state.possessed': 'Possessed',
  'room.state.clear': 'Clear',
  'room.cleared': 'Room cleared. {from} became {to}, and the answer is the same.',
  'room.gone': 'The ghost is gone, but the answer changed. This program is possessed.',
  'room.left': 'The answer changed. This program is possessed.',
  'room.haunted.one': 'The answer is the same. {lost} is still wasted: that is the ghost.',
  'room.haunted.other': 'The answer is the same. {lost} are still wasted: those are ghosts.',
  'why.needs': 'Line {early} uses {shared}, but {shared} is not ready until line {late}.',
  'why.others.one': '{n} other pair is in the wrong order too.',
  'why.others.other': '{n} other pairs are in the wrong order too.',
  'why.value.reg': '{place} should be {should}. Now it is {now}.',
  'why.value.mem': 'Memory at {place} should be {should}. Now it is {now}.',
  'place.mem': 'the value in memory',
  'place.memAt': 'memory {addr}',
  'tile.ticks': 'Ticks {n}, goal {goal}',
  'tile.ghosts': 'Ghosts {n}, goal {goal}',
  'tile.answer.ok': 'Answer {place} = {value}',
  'tile.answer.bad': 'Answer {place}: should be {should}, now {now}',
  'room.up': 'Move up',
  'room.down': 'Move down',
  'room.select': 'Select line {n}',
  'room.moveGroup': 'Move the selected line',
  'room.scoreHeading': 'Score',
  'room.undo': 'Undo',
  'room.reset': 'Start over',
  'room.next.2': 'Next room: two ghosts',
  'room.next.3': 'Next room: the trap',
  'room.waits': 'waits for line {n}',
  'room.mark.early': 'runs too early',
  'room.mark.late': 'runs too late',
  'room.listHeading': 'The lines of this room',
  'room.statusHeading': 'Where you are',
  'room.listNote': 'Select a line, then press Move up or Move down. The first and the last line stay where they are.',
  'cap2.1': 'put 4 in a box', 'cap2.2': 'save it to memory', 'cap2.3': 'bring it back', 'cap2.4': 'double it', 'cap2.5': 'bring it back again', 'cap2.6': 'add the two',
  'cap3.1': 'put 6 in a box', 'cap3.2': 'save it to memory', 'cap3.3': 'bring it back', 'cap3.4': 'double it', 'cap3.5': 'double it again', 'cap3.6': 'put 9 in another box',
};
const zhTW: Catalog = {
  'room.title': '第 {n} 間，共 3 間：{name}',
  'room.name.1': '一隻鬼',
  'room.name.2': '兩隻鬼',
  'room.name.3': '陷阱',
  'room.hero.title': '程式可以很快，但答案是錯的。',
  'room.hero.lead': '移動程式行，直到鬼都不見，而且答案還是對的。',
  'room.careful': '小心：最近的那一行，不一定是對的那一行。',
  'room.state.haunted': '鬧鬼',
  'room.state.possessed': '被附身',
  'room.state.clear': '清空',
  'room.cleared': '清空了。{from}變 {to} 拍，答案沒變。',
  'room.gone': '鬼不見了，但答案變了。這支程式被附身了。',
  'room.left': '答案變了。這支程式被附身了。',
  'room.haunted.one': '答案沒變。還浪費了 {lost}：那就是鬼。',
  'room.haunted.other': '答案沒變。還浪費了 {lost}：那些就是鬼。',
  'why.needs': '第 {early} 行要用 {shared}，但 {shared} 要到第 {late} 行才準備好。',
  'why.others.one': '另外還有 {n} 組順序也錯了。',
  'why.others.other': '另外還有 {n} 組順序也錯了。',
  'why.value.reg': '{place} 應該是 {should}，現在變成 {now}。',
  'why.value.mem': '記憶體 {place} 應該是 {should}，現在變成 {now}。',
  'place.mem': '記憶體裡的值',
  'place.memAt': '記憶體 {addr}',
  'tile.ticks': '拍數 {n}，目標 {goal}',
  'tile.ghosts': '鬼 {n}，目標 {goal}',
  'tile.answer.ok': '答案 {place} = {value}',
  'tile.answer.bad': '答案 {place}：應該是 {should}，現在變成 {now}',
  'room.up': '往上移',
  'room.down': '往下移',
  'room.select': '選第 {n} 行',
  'room.moveGroup': '移動選取的那一行',
  'room.scoreHeading': '計分',
  'room.undo': '復原',
  'room.reset': '重來',
  'room.next.2': '下一間：兩隻鬼',
  'room.next.3': '下一間：陷阱',
  'room.waits': '在等第 {n} 行',
  'room.mark.early': '太早',
  'room.mark.late': '太晚',
  'room.listHeading': '這一間的程式行',
  'room.statusHeading': '現在的情況',
  'room.listNote': '選一行，再按「往上移」或「往下移」。第一行和最後一行不能動。',
  'cap2.1': '把 4 放進一個盒子', 'cap2.2': '存進記憶體', 'cap2.3': '拿回來', 'cap2.4': '把它加倍', 'cap2.5': '再拿回來一次', 'cap2.6': '把兩個加起來',
  'cap3.1': '把 6 放進一個盒子', 'cap3.2': '存進記憶體', 'cap3.3': '拿回來', 'cap3.4': '把它加倍', 'cap3.5': '再加倍一次', 'cap3.6': '把 9 放進另一個盒子',
};
const zhCN: Catalog = {
  'room.title': '第 {n} 间，共 3 间：{name}',
  'room.name.1': '一只幽灵',
  'room.name.2': '两只幽灵',
  'room.name.3': '陷阱',
  'room.hero.title': '程序可以很快，但答案是错的。',
  'room.hero.lead': '移动代码行，直到幽灵都不见，而且答案还是对的。',
  'room.careful': '小心：最近的那一行，不一定是对的那一行。',
  'room.state.haunted': '闹鬼',
  'room.state.possessed': '被附身',
  'room.state.clear': '干净',
  'room.cleared': '清空了。{from}变 {to} 拍，答案没变。',
  'room.gone': '幽灵不见了，但答案变了。这个程序被附身了。',
  'room.left': '答案变了。这个程序被附身了。',
  'room.haunted.one': '答案没变。还浪费了 {lost}：那就是幽灵。',
  'room.haunted.other': '答案没变。还浪费了 {lost}：那些就是幽灵。',
  'why.needs': '第 {early} 行要用 {shared}，但 {shared} 要到第 {late} 行才准备好。',
  'why.others.one': '另外还有 {n} 组顺序也错了。',
  'why.others.other': '另外还有 {n} 组顺序也错了。',
  'why.value.reg': '{place} 应该是 {should}。现在是 {now}。',
  'why.value.mem': '内存 {place} 应该是 {should}。现在是 {now}。',
  'place.mem': '内存里的值',
  'place.memAt': '内存 {addr}',
  'tile.ticks': '拍数 {n}，目标 {goal}',
  'tile.ghosts': '幽灵 {n}，目标 {goal}',
  'tile.answer.ok': '答案 {place} = {value}',
  'tile.answer.bad': '答案 {place}：应该是 {should}，现在是 {now}',
  'room.up': '上移',
  'room.down': '下移',
  'room.select': '选择第 {n} 行',
  'room.moveGroup': '移动选中的那一行',
  'room.scoreHeading': '计分',
  'room.undo': '撤销',
  'room.reset': '重来',
  'room.next.2': '下一间：两只幽灵',
  'room.next.3': '下一间：陷阱',
  'room.waits': '在等第 {n} 行',
  'room.mark.early': '运行得太早',
  'room.mark.late': '运行得太晚',
  'room.listHeading': '这一间的代码行',
  'room.statusHeading': '当前情况',
  'room.listNote': '选一行，再按“上移”或“下移”。第一行和最后一行不能动。',
  'cap2.1': '把 4 放进一个盒子', 'cap2.2': '存到内存', 'cap2.3': '取回来', 'cap2.4': '把它翻倍', 'cap2.5': '再取回来一次', 'cap2.6': '把两个加起来',
  'cap3.1': '把 6 放进一个盒子', 'cap3.2': '存到内存', 'cap3.3': '取回来', 'cap3.4': '把它翻倍', 'cap3.5': '再翻倍一次', 'cap3.6': '把 9 放进另一个盒子',
};
const ja: Catalog = {
  'room.title': '部屋 {n} / 3: {name}',
  'room.name.1': 'ゴースト 1 体',
  'room.name.2': 'ゴースト 2 体',
  'room.name.3': 'わな',
  'room.hero.title': 'プログラムは速くても、答えが間違っていることがあります。',
  'room.hero.lead': 'ゴーストがいなくなり、答えも正しいままになるまで、行を動かしましょう。',
  'room.careful': '気をつけて: いちばん近い行が、正しい行とは限りません。',
  'room.state.haunted': 'とりつかれ',
  'room.state.possessed': '乗っ取られ',
  'room.state.clear': 'きれい',
  'room.cleared': '部屋をクリアしました。{from}が {to} ティックになり、答えは同じです。',
  'room.gone': 'ゴーストは消えましたが、答えが変わりました。このプログラムは乗っ取られています。',
  'room.left': '答えが変わりました。このプログラムは乗っ取られています。',
  'room.haunted.one': '答えは同じです。まだ {lost}が無駄になっています。それがゴーストです。',
  'room.haunted.other': '答えは同じです。まだ {lost}が無駄になっています。それがゴーストです。',
  'why.needs': '{early} 行目は {shared} を使いますが、{shared} は {late} 行目まで準備できません。',
  'why.others.one': 'ほかにも {n} 組の順序が間違っています。',
  'why.others.other': 'ほかにも {n} 組の順序が間違っています。',
  'why.value.reg': '{place} は {should} のはずです。今は {now} です。',
  'why.value.mem': 'メモリ {place} は {should} のはずです。今は {now} です。',
  'place.mem': 'メモリの値',
  'place.memAt': 'メモリ {addr}',
  'tile.ticks': 'ティック {n}、目標 {goal}',
  'tile.ghosts': 'ゴースト {n}、目標 {goal}',
  'tile.answer.ok': '答え {place} = {value}',
  'tile.answer.bad': '答え {place}: {should} のはずが、今は {now}',
  'room.up': '上へ',
  'room.down': '下へ',
  'room.select': '{n} 行目を選ぶ',
  'room.moveGroup': '選んだ行を動かす',
  'room.scoreHeading': 'スコア',
  'room.undo': '元に戻す',
  'room.reset': 'やり直す',
  'room.next.2': '次の部屋: ゴースト 2 体',
  'room.next.3': '次の部屋: わな',
  'room.waits': '{n} 行目を待っている',
  'room.mark.early': '動くのが早すぎる',
  'room.mark.late': '動くのが遅すぎる',
  'room.listHeading': 'この部屋の行',
  'room.statusHeading': '今の状態',
  'room.listNote': '行を選んで「上へ」か「下へ」を押します。最初の行と最後の行は動きません。',
  'cap2.1': '4 を箱に入れる', 'cap2.2': 'メモリに保存する', 'cap2.3': '取り出す', 'cap2.4': '2 倍にする', 'cap2.5': 'もう一度取り出す', 'cap2.6': '2 つを足す',
  'cap3.1': '6 を箱に入れる', 'cap3.2': 'メモリに保存する', 'cap3.3': '取り出す', 'cap3.4': '2 倍にする', 'cap3.5': 'もう一度 2 倍にする', 'cap3.6': '9 を別の箱に入れる',
};
const ko: Catalog = {
  'room.title': '{n}번째 방 (총 3개): {name}',
  'room.name.1': '유령 하나',
  'room.name.2': '유령 둘',
  'room.name.3': '함정',
  'room.hero.title': '프로그램은 빠르지만 틀릴 수 있습니다.',
  'room.hero.lead': '유령이 모두 사라지고 답도 그대로 맞을 때까지 줄을 옮기세요.',
  'room.careful': '조심하세요: 가장 가까운 줄이 항상 알맞은 줄은 아닙니다.',
  'room.state.haunted': '유령이 낌',
  'room.state.possessed': '빙의됨',
  'room.state.clear': '깨끗함',
  'room.cleared': '방을 깨끗이 했습니다. {from}이 {to}틱이 되었고, 답은 그대로입니다.',
  'room.gone': '유령은 사라졌지만 답이 바뀌었습니다. 이 프로그램은 빙의되었습니다.',
  'room.left': '답이 바뀌었습니다. 이 프로그램은 빙의되었습니다.',
  'room.haunted.one': '답은 그대로입니다. 아직 {lost}이 낭비되고 있습니다. 그것이 유령입니다.',
  'room.haunted.other': '답은 그대로입니다. 아직 {lost}이 낭비되고 있습니다. 그것이 유령입니다.',
  'why.needs': '{early}번째 줄은 {shared}을(를) 쓰지만, {shared}은(는) {late}번째 줄이 되어야 준비됩니다.',
  'why.others.one': '다른 {n}쌍도 순서가 틀렸습니다.',
  'why.others.other': '다른 {n}쌍도 순서가 틀렸습니다.',
  'why.value.reg': '{place}은 {should}이어야 합니다. 지금은 {now}입니다.',
  'why.value.mem': '메모리 {place}은 {should}이어야 합니다. 지금은 {now}입니다.',
  'place.mem': '메모리의 값',
  'place.memAt': '메모리 {addr}',
  'tile.ticks': '틱 {n}, 목표 {goal}',
  'tile.ghosts': '유령 {n}, 목표 {goal}',
  'tile.answer.ok': '답 {place} = {value}',
  'tile.answer.bad': '답 {place}: {should}이어야 하는데 지금은 {now}',
  'room.up': '위로',
  'room.down': '아래로',
  'room.select': '{n}번째 줄 선택',
  'room.moveGroup': '선택한 줄 옮기기',
  'room.scoreHeading': '점수',
  'room.undo': '실행 취소',
  'room.reset': '처음부터',
  'room.next.2': '다음 방: 유령 둘',
  'room.next.3': '다음 방: 함정',
  'room.waits': '{n}번째 줄을 기다림',
  'room.mark.early': '너무 일찍 실행됨',
  'room.mark.late': '너무 늦게 실행됨',
  'room.listHeading': '이 방의 줄',
  'room.statusHeading': '현재 상태',
  'room.listNote': '줄을 선택한 뒤 "위로" 또는 "아래로"를 누르세요. 첫 줄과 마지막 줄은 움직이지 않습니다.',
  'cap2.1': '4를 상자에 넣기', 'cap2.2': '메모리에 저장하기', 'cap2.3': '다시 가져오기', 'cap2.4': '두 배로 만들기', 'cap2.5': '한 번 더 가져오기', 'cap2.6': '둘을 더하기',
  'cap3.1': '6을 상자에 넣기', 'cap3.2': '메모리에 저장하기', 'cap3.3': '다시 가져오기', 'cap3.4': '두 배로 만들기', 'cap3.5': '한 번 더 두 배로 만들기', 'cap3.6': '9를 다른 상자에 넣기',
};
const es: Catalog = {
  'room.title': 'Sala {n} de 3: {name}',
  'room.name.1': 'Un fantasma',
  'room.name.2': 'Dos fantasmas',
  'room.name.3': 'La trampa',
  'room.hero.title': 'Un programa puede ser rápido y estar equivocado.',
  'room.hero.lead': 'Mueve líneas hasta que no quede ningún fantasma y la respuesta siga siendo correcta.',
  'room.careful': 'Cuidado: la línea más cercana no siempre es la correcta.',
  'room.state.haunted': 'Embrujado',
  'room.state.possessed': 'Poseído',
  'room.state.clear': 'Limpio',
  'room.cleared': 'Sala despejada. {from} pasaron a {to}, y la respuesta es la misma.',
  'room.gone': 'El fantasma se fue, pero la respuesta cambió. Este programa está poseído.',
  'room.left': 'La respuesta cambió. Este programa está poseído.',
  'room.haunted.one': 'La respuesta es la misma. Aún se desperdicia {lost}: ese es el fantasma.',
  'room.haunted.other': 'La respuesta es la misma. Aún se desperdician {lost}: esos son fantasmas.',
  'why.needs': 'La línea {early} usa {shared}, pero {shared} no está listo hasta la línea {late}.',
  'why.others.one': '{n} otro par también está en el orden equivocado.',
  'why.others.other': '{n} otros pares también están en el orden equivocado.',
  'why.value.reg': '{place} debería ser {should}. Ahora es {now}.',
  'why.value.mem': 'La memoria en {place} debería ser {should}. Ahora es {now}.',
  'place.mem': 'el valor en la memoria',
  'place.memAt': 'memoria {addr}',
  'tile.ticks': 'Tics {n}, meta {goal}',
  'tile.ghosts': 'Fantasmas {n}, meta {goal}',
  'tile.answer.ok': 'Respuesta {place} = {value}',
  'tile.answer.bad': 'Respuesta {place}: debería ser {should}, ahora {now}',
  'room.up': 'Subir',
  'room.down': 'Bajar',
  'room.select': 'Seleccionar la línea {n}',
  'room.moveGroup': 'Mover la línea seleccionada',
  'room.scoreHeading': 'Marcador',
  'room.undo': 'Deshacer',
  'room.reset': 'Empezar de nuevo',
  'room.next.2': 'Siguiente sala: dos fantasmas',
  'room.next.3': 'Siguiente sala: la trampa',
  'room.waits': 'espera a la línea {n}',
  'room.mark.early': 'se ejecuta demasiado pronto',
  'room.mark.late': 'se ejecuta demasiado tarde',
  'room.listHeading': 'Las líneas de esta sala',
  'room.statusHeading': 'Dónde estás',
  'room.listNote': 'Selecciona una línea y pulsa Subir o Bajar. La primera y la última no se mueven.',
  'cap2.1': 'pon 4 en una caja', 'cap2.2': 'guárdalo en la memoria', 'cap2.3': 'tráelo de vuelta', 'cap2.4': 'dóblalo', 'cap2.5': 'tráelo de vuelta otra vez', 'cap2.6': 'suma los dos',
  'cap3.1': 'pon 6 en una caja', 'cap3.2': 'guárdalo en la memoria', 'cap3.3': 'tráelo de vuelta', 'cap3.4': 'dóblalo', 'cap3.5': 'dóblalo otra vez', 'cap3.6': 'pon 9 en otra caja',
};
const vi: Catalog = {
  'room.title': 'Phòng {n} trên 3: {name}',
  'room.name.1': 'Một bóng ma',
  'room.name.2': 'Hai bóng ma',
  'room.name.3': 'Cái bẫy',
  'room.hero.title': 'Một chương trình có thể nhanh mà vẫn sai.',
  'room.hero.lead': 'Hãy chuyển các dòng cho đến khi không còn bóng ma nào và đáp án vẫn đúng.',
  'room.careful': 'Cẩn thận: dòng gần nhất không phải lúc nào cũng là dòng đúng.',
  'room.state.haunted': 'Bị ám',
  'room.state.possessed': 'Bị nhập',
  'room.state.clear': 'Sạch',
  'room.cleared': 'Đã dọn sạch phòng. {from} thành {to} nhịp, và đáp án vẫn như cũ.',
  'room.gone': 'Bóng ma đã biến mất, nhưng đáp án đã đổi. Chương trình này bị nhập.',
  'room.left': 'Đáp án đã đổi. Chương trình này bị nhập.',
  'room.haunted.one': 'Đáp án vẫn như cũ. Vẫn còn lãng phí {lost}: đó là bóng ma.',
  'room.haunted.other': 'Đáp án vẫn như cũ. Vẫn còn lãng phí {lost}: đó là những bóng ma.',
  'why.needs': 'Dòng {early} dùng {shared}, nhưng {shared} chỉ sẵn sàng ở dòng {late}.',
  'why.others.one': '{n} cặp khác cũng sai thứ tự.',
  'why.others.other': '{n} cặp khác cũng sai thứ tự.',
  'why.value.reg': '{place} đáng lẽ là {should}. Bây giờ là {now}.',
  'why.value.mem': 'Bộ nhớ tại {place} đáng lẽ là {should}. Bây giờ là {now}.',
  'place.mem': 'giá trị trong bộ nhớ',
  'place.memAt': 'bộ nhớ {addr}',
  'tile.ticks': 'Nhịp {n}, mục tiêu {goal}',
  'tile.ghosts': 'Bóng ma {n}, mục tiêu {goal}',
  'tile.answer.ok': 'Đáp án {place} = {value}',
  'tile.answer.bad': 'Đáp án {place}: đáng lẽ là {should}, bây giờ là {now}',
  'room.up': 'Chuyển lên',
  'room.down': 'Chuyển xuống',
  'room.select': 'Chọn dòng {n}',
  'room.moveGroup': 'Chuyển dòng đã chọn',
  'room.scoreHeading': 'Điểm số',
  'room.undo': 'Hoàn tác',
  'room.reset': 'Làm lại',
  'room.next.2': 'Phòng tiếp theo: hai bóng ma',
  'room.next.3': 'Phòng tiếp theo: cái bẫy',
  'room.waits': 'chờ dòng {n}',
  'room.mark.early': 'chạy quá sớm',
  'room.mark.late': 'chạy quá muộn',
  'room.listHeading': 'Các dòng của phòng này',
  'room.statusHeading': 'Bạn đang ở đâu',
  'room.listNote': 'Chọn một dòng rồi bấm Chuyển lên hoặc Chuyển xuống. Dòng đầu và dòng cuối đứng yên.',
  'cap2.1': 'bỏ 4 vào một cái hộp', 'cap2.2': 'lưu nó vào bộ nhớ', 'cap2.3': 'lấy nó lại', 'cap2.4': 'nhân đôi nó', 'cap2.5': 'lấy nó lại lần nữa', 'cap2.6': 'cộng hai số',
  'cap3.1': 'bỏ 6 vào một cái hộp', 'cap3.2': 'lưu nó vào bộ nhớ', 'cap3.3': 'lấy nó lại', 'cap3.4': 'nhân đôi nó', 'cap3.5': 'nhân đôi nó lần nữa', 'cap3.6': 'bỏ 9 vào một cái hộp khác',
};
export const ROOM_COPY: Readonly<Record<Lang, Catalog>> = { en, 'zh-TW': zhTW, 'zh-CN': zhCN, ja, ko, es, vi };
export function sR(key: RoomKey, params?: Params): string {
  return format(ROOM_COPY[getLang()]?.[key] ?? en[key], params);
}

const ticksText = (n: number): string => sT(n === 1 ? 'tick.one' : 'tick.other', { n: formatNumber(n) });
/** The state word of the band: "Possessed". */
export const stateWord = (e: Pick<Evaluation, 'state'>): string => sR(`room.state.${e.state}` as RoomKey);
/** Sentences are joined with one space, except after a full stop that already leaves a gap (Chinese, Japanese). */
export function joinSentences(...parts: string[]): string {
  return parts.filter((x) => x !== '').reduce((all, x) => (all === '' ? x : all.endsWith('。') ? `${all}${x}` : `${all} ${x}`), '');
}
/** The caption of an original line: the first six are per room, the last two (get ready to stop, stop) are shared. */
export function captionOf(room: Exclude<RoomId, 1>, originalLine: number, lastLine: number): string {
  if (originalLine === lastLine) return sT('cap.7');
  if (originalLine === lastLine - 1) return sT('cap.6');
  return sR(`cap${room}.${originalLine}` as RoomKey);
}
/** A register by name, a word of memory by its address. */
export const placeText = (p: Place): string => (p.kind === 'reg' ? registerName(p.id) : sR('place.memAt', { addr: `0x${p.addr.toString(16).padStart(8, '0')}` }));
/** The shared place in a sentence: "$t2", or "the value in memory" for a word. */
const sharedText = (p: Place): string => (p.kind === 'reg' ? registerName(p.id) : sR('place.mem'));
/** "Line 4 uses $t2, but $t2 is not ready until line 5." */
export function reasonSentence(r: Reason): string {
  return sR('why.needs', { early: formatNumber(r.early), late: formatNumber(r.late), shared: sharedText(r.shared) });
}
/** "$t3 should be 24. Now it is 0." */
export function valueSentence(r: Reason): string {
  return sR(r.place.kind === 'reg' ? 'why.value.reg' : 'why.value.mem', { place: placeText(r.place), should: formatNumber(r.should), now: formatNumber(r.now) });
}
/** "1 other pair is in the wrong order too." Empty when only one pair is reversed. */
export function othersSentence(r: Reason): string {
  return r.others === 0 ? '' : sR(r.others === 1 ? 'why.others.one' : 'why.others.other', { n: formatNumber(r.others) });
}
/** The whole "why" paragraph of a possessed order: the reason, the wrong value and, when there are more, the other pairs. */
export function whyText(r: Reason): string {
  return joinSentences(reasonSentence(r), valueSentence(r), othersSentence(r));
}
/** The sentence under the state word. `startTicks` is the tick count of the room's original order. */
export function stateSentence(e: Evaluation, startTicks: number): string {
  if (e.state === 'possessed') return sR(e.wasted === 0 ? 'room.gone' : 'room.left');
  if (e.state === 'haunted') return sR(e.wasted === 1 ? 'room.haunted.one' : 'room.haunted.other', { lost: ticksText(e.wasted) });
  return sR('room.cleared', { from: ticksText(startTicks), to: formatNumber(e.ticks) });
}
export interface Tiles { ticks: string; ghosts: string; answer: string }
/** The three score tiles: "Ticks 13, goal 12", "Ghosts 1, goal 0", "Answer $t3 = 24" (or "...: should be 24, now 0"). */
export function tileTexts(e: Evaluation, goal: { ticks: number; ghosts: number }, a: AnswerView): Tiles {
  const place = placeText(a.place);
  return {
    ticks: sR('tile.ticks', { n: formatNumber(e.ticks), goal: formatNumber(goal.ticks) }),
    ghosts: sR('tile.ghosts', { n: formatNumber(e.wasted), goal: formatNumber(goal.ghosts) }),
    answer: a.ok ? sR('tile.answer.ok', { place, value: formatNumber(a.should) }) : sR('tile.answer.bad', { place, should: formatNumber(a.should), now: formatNumber(a.now) }),
  };
}
