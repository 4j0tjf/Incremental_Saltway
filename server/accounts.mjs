// Account tool for the server PC administrator (GDD 23: accounts are issued ahead of time).
//
//   npm run account -- add <id> [password]     issue an account; without a password one is made up and printed
//   npm run account -- passwd <id> [password]  set a new password
//   npm run account -- nick-reset <id>         clear the nickname so the player picks again
//   npm run account -- remove <id>
//   npm run account -- list
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const store = new Store(resolve(process.env.SALTWAY_DATA ?? join(HERE, 'data', 'accounts.json')));
const [cmd, id, given] = process.argv.slice(2);

/** A password a person can read aloud: 10 letters and digits, no look-alikes. */
const makePassword = () => [...randomBytes(10)].map((b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');

try {
  switch (cmd) {
    case 'add': {
      const pw = given ?? makePassword();
      const a = store.add(id, pw);
      console.log(`발급: ${a.id}${given ? '' : `  임시 비밀번호: ${pw}`}`);
      break;
    }
    case 'passwd': {
      const pw = given ?? makePassword();
      store.setPassword(id, pw);
      console.log(`변경: ${id}${given ? '' : `  새 비밀번호: ${pw}`}`);
      break;
    }
    case 'nick-reset':
      store.clearNickname(id);
      console.log(`닉네임 초기화: ${id}`);
      break;
    case 'remove':
      store.remove(id);
      console.log(`삭제: ${id}`);
      break;
    case 'list':
      for (const a of store.list()) console.log(`${a.id}\t${a.nickname ?? '(닉네임 없음)'}\t${a.created}`);
      if (!store.list().length) console.log('계정이 없습니다.');
      break;
    default:
      console.log('사용법: npm run account -- add|passwd|nick-reset|remove|list <아이디> [비밀번호]');
      process.exitCode = 1;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
