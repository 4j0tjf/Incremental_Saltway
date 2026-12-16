// Boards 21–26: sign in on the server PC, name yourself once, then straight into the game.
//   first login  21 → 22 → 23      returning account  21 → 23
// Typing never reaches the game: the screen owns the keyboard while it is open.
import { DEMO_ACCOUNT, type Account, type AuthApi } from '../net/auth';
import { checkNickname, NICK_MAX, nickLength } from '../net/nickname';

type View = 'login' | 'nickname';

const MSG = {
  invalid: '아이디 또는 비밀번호를 확인하세요.',
  offline: '서버 PC에 연결할 수 없어요. 연결 상태를 확인하세요.',
  back: '서버에 다시 연결됐어요. 비밀번호를 입력하세요.',
  limited: '로그인 시도가 많아요. 잠시 후 다시 시도하세요.',
  taken: '이미 쓰고 있는 이름이에요. 다른 이름을 입력하세요.',
  saveOffline: '서버 PC에 연결할 수 없어요. 다시 연결되면 저장 결과를 확인합니다.',
  expired: '로그인이 끝났어요. 다시 로그인하세요.',
  hint: '한글, 영문, 숫자를 조합해 2~12자로 입력하세요.',
};

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class LoginScreen {
  private root: HTMLElement;
  private view: View = 'login';
  private online = true;
  /** Set after a failed request so Enter means "check the connection again". */
  private offline = false;
  private busy = false;
  private alert = '';
  private info = '';
  private poll = 0;
  private open = false;

  constructor(private auth: AuthApi, private onEnter: (a: Account) => void) {
    this.root = document.getElementById('login')!;
    this.root.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit();
    });
    this.root.addEventListener('keydown', (e) => {
      // Enter while a Hangul syllable is still being composed finishes the syllable, not the form (GDD 23).
      if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) {
        e.preventDefault();
        return;
      }
      // Esc on the nickname step ends the limited session (GDD 23).
      if (e.key === 'Escape' && this.view === 'nickname' && !this.busy) {
        e.preventDefault();
        void this.logout();
      }
    });
    this.root.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.name === 'nickname') this.updateCount(t.value);
    });
  }

  /** Open on start or after leaving the game; works out which step this session is on. */
  async start(message = '') {
    this.open = true;
    this.root.classList.remove('hidden');
    this.alert = message;
    this.info = '';
    this.view = 'login';
    this.render();
    const me = await this.auth.me();
    if (me.ok) {
      if (me.data.nickname) return this.enter(me.data);
      this.view = 'nickname';
    } else if (me.code === 'offline') {
      this.online = false;
      this.offline = true;
      this.alert = MSG.offline;
    } else {
      this.online = await this.auth.status();
    }
    this.render();
    this.watch();
  }

  /** While open, keep the server chip honest (21 "서버 연결됨" / 25 "연결 끊김"). */
  private watch() {
    clearInterval(this.poll);
    this.poll = window.setInterval(async () => {
      if (!this.open || this.busy) return;
      const up = await this.auth.status();
      if (up !== this.online) {
        this.online = up;
        this.renderChip();
      }
    }, 8000);
  }

  private close() {
    this.open = false;
    clearInterval(this.poll);
    this.root.classList.add('hidden');
    this.root.innerHTML = '';
  }

  private enter(a: Account) {
    this.close();
    this.onEnter(a);
  }

  private async logout() {
    await this.auth.logout();
    this.view = 'login';
    this.alert = '';
    this.info = '';
    this.render();
  }

  private field(name: string): HTMLInputElement | null {
    return this.root.querySelector(`input[name="${name}"]`);
  }

  private async submit() {
    if (this.busy) return;
    this.busy = true;
    this.renderButton();
    try {
      if (this.view === 'login') await this.submitLogin();
      else await this.submitNickname();
    } finally {
      this.busy = false;
      if (this.open) this.renderButton();
    }
  }

  private async submitLogin() {
    const id = this.field('username')?.value.trim() ?? '';
    const pw = this.field('password')?.value ?? '';
    if (this.offline) {
      // 25: Enter checks the connection; once the server is back the password is asked for again.
      this.online = await this.auth.status();
      if (!this.online) return this.render();
      this.offline = false;
      this.alert = '';
      this.info = MSG.back;
      this.render({ id, focus: 'password' });
      return;
    }
    if (!id) return this.render({ focus: 'username' });
    if (!pw) return this.render({ id, focus: 'password' });
    const r = await this.auth.login(id, pw);
    if (r.ok) {
      this.online = true;
      this.alert = '';
      if (r.data.nickname) return this.enter(r.data);
      this.view = 'nickname';
      this.render();
      return;
    }
    // 24: same words for a wrong password and an unknown id; keep the id, clear the password.
    if (r.code === 'offline') {
      this.online = false;
      this.offline = true;
      this.alert = MSG.offline;
    } else this.alert = r.code === 'limited' ? r.message || MSG.limited : MSG.invalid;
    this.info = '';
    this.render({ id, focus: 'password' });
  }

  private async submitNickname() {
    const input = this.field('nickname');
    const raw = input?.value ?? '';
    if (this.offline) {
      // Saved before the line dropped? Read the server's answer before asking again.
      const me = await this.auth.me();
      if (me.ok && me.data.nickname) return this.enter(me.data);
      if (!me.ok && me.code === 'offline') return this.render({ nick: raw });
      if (!me.ok) return this.start(MSG.expired);
      this.offline = false;
      this.online = true;
      this.alert = '';
    }
    const c = checkNickname(raw);
    if (!c.ok) {
      this.alert = c.reason;
      return this.render({ nick: raw });
    }
    const r = await this.auth.setNickname(c.name);
    if (r.ok && r.data.nickname) return this.enter(r.data);
    if (!r.ok && r.code === 'unauthorized') return this.start(MSG.expired);
    if (!r.ok && r.code === 'offline') {
      this.online = false;
      this.offline = true;
      this.alert = MSG.saveOffline;
    } else this.alert = !r.ok && r.code === 'taken' ? MSG.taken : (!r.ok && r.message) || MSG.hint;
    this.render({ nick: raw });
  }

  private updateCount(value: string) {
    const el = this.root.querySelector('.count');
    if (el) el.textContent = `${nickLength(value.trim())} / ${NICK_MAX}`;
  }

  private chipHtml() {
    if (this.auth.kind === 'demo') return `<span class="server demo">● 체험 모드</span>`;
    return this.online ? `<span class="server">● 서버 연결됨</span>` : `<span class="server off">연결 끊김</span>`;
  }

  private renderChip() {
    const el = this.root.querySelector('.server');
    if (el) el.outerHTML = this.chipHtml();
  }

  private buttonText() {
    if (this.busy) return '확인 중…';
    if (this.offline) return this.view === 'login' ? '연결 다시 확인' : '저장 결과 다시 확인';
    return this.view === 'login' ? '로그인' : '닉네임 저장 후 게임 시작';
  }

  private renderButton() {
    const b = this.root.querySelector<HTMLButtonElement>('button.confirm');
    if (!b) return;
    b.disabled = this.busy;
    b.innerHTML = `<span class="key">Enter</span>${this.buttonText()}`;
  }

  private render(keep: { id?: string; nick?: string; focus?: 'username' | 'password' } = {}) {
    const alert = this.alert ? `<p class="alert" role="alert">${esc(this.alert)}</p>` : this.info ? `<p class="info">${esc(this.info)}</p>` : '';
    const demo = this.auth.kind === 'demo' ? `<p class="demohint">서버 PC 없이 이 브라우저에서만 도는 체험판이에요. 체험 계정: <b>${DEMO_ACCOUNT.id}</b> · 비밀번호 <b>${DEMO_ACCOUNT.password}</b></p>` : '';
    let form: string;
    let guide: string;
    if (this.view === 'login') {
      form = `<h2><img src="icons/anchor.svg" alt="">로그인${this.chipHtml()}</h2>
        <label for="lg-id">아이디</label>
        <input id="lg-id" name="username" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="40" value="${esc(keep.id ?? '')}">
        <label for="lg-pw">비밀번호</label>
        <input id="lg-pw" name="password" type="password" autocomplete="current-password" maxlength="200" placeholder="비밀번호를 입력하세요">
        ${alert}${demo}`;
      guide = `<span class="key">Tab</span>입력칸 이동<span class="key">Enter</span>확인`;
    } else {
      const nick = keep.nick ?? '';
      form = `<h2><img src="icons/anchor.svg" alt="">첫 항해 등록${this.chipHtml()}</h2>
        <div class="identity"><img src="art/player-1.svg" alt=""><div><b>어떤 이름으로 불러 드릴까요?</b><br>원정대와 지도에 표시할 이름이에요.</div></div>
        <label for="lg-nick">닉네임 <small class="count">${nickLength(nick.trim())} / ${NICK_MAX}</small></label>
        <input id="lg-nick" name="nickname" autocomplete="nickname" spellcheck="false" value="${esc(nick)}">
        ${alert || `<p class="hint">${MSG.hint}</p>`}`;
      guide = `<span class="key">Tab</span>입력칸 이동<span class="key">Enter</span>확인<span class="key">Esc</span>로그아웃`;
    }
    this.root.innerHTML = `<div class="auth"><h1 class="logo">소금길</h1>
      <form class="panel" novalidate>${form}<button class="confirm" type="submit"></button></form></div>
      <div class="keyguide">${guide}</div>`;
    this.renderButton();
    const focus = this.view === 'nickname' ? this.field('nickname') : this.field(keep.focus ?? (keep.id ? 'password' : 'username'));
    focus?.focus();
    if (focus && this.view === 'nickname') focus.setSelectionRange(focus.value.length, focus.value.length);
  }
}
