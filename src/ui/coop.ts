// The expedition window (C): boards 63–66, 68, 194–196 of docs/requests/01-prototype.md.
import type { RoomView } from '../net/coop';
import { spentTotal, type Purchase } from '../sim/ledger';
import { esc, icon, keycap, set } from './hud';

export type Fail = 'save' | 'sync' | 'server' | 'closed' | 'replaced';
export type JoinError = 'badcode' | 'full' | 'limited' | 'busy' | 'closed' | 'server';

export type CoopView =
  | { v: 'menu'; sel: number; offline: boolean; busy: boolean }
  /** The room as the host sees it (board 64), or as anyone sees it from the party panel (board 68). */
  | { v: 'room' }
  /** The purchases made with the shared money (board 73's list; the approval threshold is still undecided). */
  | { v: 'ledger' }
  | { v: 'code'; text: string; error: JoinError | null; wait: number; busy: boolean }
  /** Joining: the steps of board 195, each waiting / running / done. */
  | { v: 'joining'; step: 0 | 1 | 2; hostName: string; late: boolean }
  | { v: 'fail'; kind: Fail; detail: string };

export interface CoopCtx {
  nick: string;
  role: 'solo' | 'host' | 'guest';
  pid: number;
  room: RoomView | null;
  /** Seconds since the room list was received, for a dropped seat's countdown. */
  since: number;
  /** The personal archipelago's money and bag, shown when saving it failed (board 194). */
  personal: { money: number; bag: number; cap: number };
  /** Static demo build: there is no server PC to meet at. */
  demo: boolean;
  /** The shared money and the purchase ledger of the archipelago being played. */
  money: number;
  purchases: Purchase[];
}

const hat = (pid: number, size = 56) => `<img class="hat" src="art/player-${((pid - 1) % 4) + 1}.svg" alt="" width="${size}" height="${size}">`;

const btn = (key: string | null, label: string, act: string, cls = '') =>
  `<div class="btn ${cls}" data-co="${act}">${key ? keycap(key) : ''}${label}</div>`;

const row = (i: number, sel: number, ico: string, title: string, sub: string, right: string, off = false) =>
  `<div class="${i === sel ? 'on' : ''} ${off ? 'off' : ''}" data-co-row="${i}">${icon(ico, 40)}<span><b>${title}</b><small>${sub}</small></span><span class="right">${right}</span></div>`;

/** Letters and digits as the code box shows them: always six cells. */
const codeBox = (text: string, error = false) =>
  `<div class="codebox ${error ? 'bad' : ''}">${Array.from({ length: 6 }, (_, i) => `<i>${esc(text[i] ?? '·')}</i>`).join('')}</div>`;

export function renderCoop(ui: CoopView, c: CoopCtx) {
  switch (ui.v) {
    case 'menu': {
      const dis = c.demo || ui.offline;
      const note = c.demo ? '이 시연판에는 서버 PC가 없어 협동을 열 수 없어요. 서버 PC에서 실행한 소금길에서 열어 보세요.'
        : ui.offline ? '서버 PC에 연결되지 않아요. 내 군도로 계속하거나 잠시 뒤에 다시 시도하세요.'
        : '내 군도의 돈과 짐은 그대로 남습니다. 협동 군도는 방장 기기에 저장됩니다.';
      set('modal', `<h2>${icon('chart')}원정대 · 군도 선택<span class="tag">개인 진행 저장됨</span></h2>
        <div class="ups menu">
          ${row(0, ui.sel, 'warehouse', '내 군도', '흰부두 · 혼자 하기', '이어하기')}
          ${row(1, ui.sel, 'flag', '협동 군도 만들기', '새 원정대의 방장이 됩니다.', '2~4인', dis)}
          ${row(2, ui.sel, 'coin', '초대 코드로 참가', '친구의 군도에 내 캐릭터로 참가합니다.', '코드 입력', dis)}
        </div>
        <div class="conote ${dis ? 'warn' : ''}">${note}</div>
        <div class="cobtns">${btn('E', ui.sel === 2 ? '코드로 참가' : ui.sel === 1 ? '협동 군도 만들기' : '내 군도로 계속', 'ok', 'go')}${btn('Esc', '닫기', 'close')}</div>`);
      return;
    }
    case 'room': {
      const r = c.room;
      const host = c.role === 'host';
      const seats = Array.from({ length: r?.max ?? 4 }, (_, i) => {
        const s = r?.seats.find((x) => x.pid === i + 1);
        if (!s) return `<div class="seat free">${icon('anchor', 40)}<b>빈자리</b><span class="pill paper">초대 가능</span></div>`;
        return `<div class="seat ${s.pid === c.pid ? 'me' : ''} ${s.online ? '' : 'away'}">${hat(s.pid)}<b>${esc(s.name)}</b><span class="pill ${s.pid === 1 ? '' : 'paper'}">${s.pid === 1 && s.online ? '방장' : s.online ? '참가자' : `연결 끊김 · ${Math.max(0, Math.ceil((s.left ?? 0) - c.since))}초`}</span></div>`;
      }).join('');
      const n = r?.seats.length ?? 1;
      const name = r?.seats[0]?.name ?? c.nick;
      set('modal', `<h2>${icon('dock')}${esc(name)}의 군도<span class="tag">${host ? '방장' : '참가자'} ${n} / ${r?.max ?? 4}</span></h2>
        <div class="seats">${seats}</div>
        <div class="conote">${host ? '친구에게 아래 초대 코드를 알려 주세요. 친구가 로그인한 뒤 원정대에서 참가할 수 있어요.' : '방장이 열어 둔 군도에 함께 있어요. 방장이 나가면 방이 닫히고 내 군도로 돌아가요.'}</div>
        ${r ? `<div class="invite">${codeBox(r.code)}<small>초대 코드는 방이 닫히면 쓸 수 없어요.</small></div>` : ''}
        <div class="cobtns three">${btn('E', host ? '흰부두로 돌아가기' : '계속하기', 'ok', 'go')}${btn('L', '구매 기록', 'ledger')}${btn(null, host ? '방 닫고 내 군도로' : '나가고 내 군도로', 'leave')}</div>`);
      return;
    }
    case 'ledger': {
      const list = c.purchases.slice().reverse();
      const names = (pid: number) => esc(c.room?.seats.find((x) => x.pid === pid)?.name ?? (pid === c.pid ? c.nick : `${pid}번`));
      const at = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      const rows = list.slice(0, 8).map((p) => `<div><span class="t">${at(p.at)}</span><span>${names(p.pid)} · ${esc(p.what)}</span><b class="${p.amount < 0 ? 'neg' : 'pos'}">${p.amount < 0 ? '−' : '+'}${Math.abs(p.amount).toLocaleString('ko-KR')}원</b></div>`).join('');
      set('modal', `<h2>${icon('coin')}원정대 구매 기록<span class="tag">공동 자금 ${c.money.toLocaleString('ko-KR')}원</span></h2>
        <div class="stats3"><div><small>기록된 구매</small><b>${c.purchases.length}건</b></div><div><small>기록된 지출</small><b>${spentTotal(c.purchases).toLocaleString('ko-KR')}원</b></div><div><small>확인 기준</small><b>아직 없음</b></div></div>
        <div class="ledgerlist">${rows || '<p class="empty">아직 구매한 것이 없어요.</p>'}</div>
        <div class="conote">구매는 누르는 즉시 확정되고, 최근 50건까지 기록해요. 기본 강화는 모두에게 한 번만 적용돼요.${list.length > 8 ? ` 가장 최근 8건을 보여 줘요.` : ''}</div>
        <div class="cobtns">${btn('E', '돌아가기', 'ok', 'go')}${btn('Esc', '닫기', 'close')}</div>`);
      return;
    }
    case 'code': {
      const err = ui.error;
      const msg = err === 'badcode' ? '이 코드를 쓰는 군도가 없어요. 방장에게 다시 확인해 주세요.'
        : err === 'full' ? '이 군도는 자리가 다 찼어요. 방장에게 자리를 비워 달라고 부탁하세요.'
        : err === 'limited' ? `틀린 코드가 많아요. ${ui.wait}초 뒤에 다시 입력하세요.`
        : err === 'busy' ? '이미 다른 협동 군도에 들어가 있어요. 그 방을 나간 뒤 다시 시도하세요.'
        : err === 'closed' ? '이 군도의 방이 닫혔어요. 방장에게 새 코드를 받으세요.'
        : err === 'server' ? '서버 PC에 연결하지 못했어요. 잠시 뒤 다시 시도하거나 내 군도로 돌아가세요.'
        : '영문과 숫자 여섯 자리 · 글자 사이 띄어쓰기는 무시해요';
      set('modal', `<h2>${icon('coin')}협동 군도 참가<span class="tag ${err ? 'red' : ''}">${err ? '참가 실패' : `참가자 · ${esc(c.nick)}`}</span></h2>
        <div class="who">${hat(c.pid > 1 ? c.pid : 2, 64)}<span><b>방장이 보낸 코드를 입력하세요.</b><small>군도를 옮기기 전에 내 진행을 저장했습니다.</small></span></div>
        ${codeBox(ui.text, !!err)}
        <div class="conote ${err ? 'warn' : ''}">${msg}</div>
        <div class="cobtns">${btn('Enter', ui.busy ? '확인하는 중…' : err ? '다시 시도' : '참가하기', 'ok', ui.busy || ui.text.length < 6 ? 'go off' : 'go')}${btn('Esc', '내 군도로', 'close')}</div>`);
      return;
    }
    case 'joining': {
      const at = ui.step;
      const st = (i: number) => (i < at ? '<b class="ok">✓ 완료</b>' : i === at ? '<b class="run">불러오는 중</b>' : '<b class="wait">대기</b>');
      set('modal', `<h2>${icon('chart')}${esc(ui.hostName)}의 군도에 참가하는 중<span class="tag">${esc(c.nick)} · 참가자</span></h2>
        <div class="peers"><div>${hat(1, 48)}<span><b>${esc(ui.hostName)}</b><small>방장 · 흰부두</small></span></div><div>${hat(c.pid > 1 ? c.pid : 2, 48)}<span><b>${esc(c.nick)}</b><small>개인 군도 저장 완료</small></span></div></div>
        <div class="steplist"><div><span>초대 코드 확인</span>${st(0)}</div><div><span>지도와 채집 기록</span>${st(1)}</div><div><span>공장 · 공동 자금 · 내 짐</span>${st(2)}</div></div>
        <div class="conote ${ui.late ? 'warn' : ''}">${ui.late ? '기록이 오래 걸려요. 다시 받거나 내 군도로 돌아갈 수 있어요.' : '한 시점의 기록을 모두 받으면 이동할 수 있습니다. 기다리는 동안 누른 키는 적용되지 않아요.'}</div>
        <div class="cobtns">${btn(ui.late ? 'E' : null, '다시 받기', 'retry', ui.late ? 'go' : '')}${btn(null, '참가 취소', 'close')}</div>`);
      return;
    }
    case 'fail': {
      const p = c.personal;
      const copy: Record<Fail, [string, string, string, string, string]> = {
        save: ['개인 군도를 저장하지 못했어요', '이동 보류', `협동방에 아직 참가하지 않았습니다. 이 기기의 저장 공간을 확인한 뒤 다시 시도하세요. 지금 하던 작업은 그대로 남아 있어요.`, '저장 다시 시도', '개인 군도 계속하기'],
        sync: ['지도를 끝까지 받지 못했어요', '아직 참가 전', '다시 시도하면 최신 위치와 소지품을 한 번에 불러옵니다. 돌아가기를 눌러도 내 개인 진행은 유지됩니다.', '다시 받기', '개인 군도로'],
        server: ['서버 PC에 연결하지 못했어요', '연결 실패', '서버 PC가 켜져 있는지, 같은 네트워크에 있는지 확인하세요. 내 개인 진행은 그대로예요.', '다시 시도', '개인 군도로'],
        closed: ['협동 군도가 닫혔어요', '방 종료', '방장이 나갔거나 연결이 오래 끊겼어요. 내 개인 군도로 돌아왔어요.', '확인', '닫기'],
        replaced: ['다른 화면에서 접속했어요', '연결 종료', '같은 계정으로 다른 창에서 접속해 이 연결을 닫았어요. 내 개인 군도로 돌아왔어요.', '확인', '닫기'],
      };
      const [title, tag, text, a, b] = copy[ui.kind];
      set('modal', `<h2>${icon(ui.kind === 'save' ? 'box' : 'clock')}${title}<span class="tag red">${tag}</span></h2>
        <div class="who">${icon(ui.kind === 'save' ? 'warehouse' : 'flag', 56)}<span><b>${ui.kind === 'save' ? `${esc(c.nick)}의 흰부두` : '내 군도는 그대로예요'}</b><small>${ui.kind === 'save' ? `내 짐 ${p.bag} / ${p.cap}　·　보유 자금 ${p.money.toLocaleString('ko-KR')}원` : esc(ui.detail)}</small></span></div>
        <div class="conote warn">${text}</div>
        <div class="cobtns">${btn('E', a, 'ok', 'go')}${btn(null, b, 'close')}</div>`);
    }
  }
}
