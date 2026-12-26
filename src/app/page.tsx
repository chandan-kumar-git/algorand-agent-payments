import { Desk } from '../ui/Desk'
export default function Page() {
  return <><header className="top"><a href="/" className="brand"><svg viewBox="0 0 34 20" width="38" height="22" aria-hidden="true"><rect x="1" y="1" width="32" height="18" rx="9" fill="#ff4b0a" /><rect x="10" y="1" width="14" height="18" fill="#fff" /><circle cx="17" cy="10" r="4.6" fill="#e0a21c" /></svg>Agent Payments</a><nav aria-label="Main"><a href="#wallet">Wallet</a><a href="https://github.com/chandan-kumar-git/algorand-agent-payments">Source code</a></nav></header><main><Desk /></main><footer className="foot"><p>Student project on Algorand TestNet. Test tokens have no value.</p></footer></>
}
