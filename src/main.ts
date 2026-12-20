// The page starts here. R0 placeholder: the factory floor arrives in round 1.
const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');
app.textContent = 'Minion Shift — the factory floor is being poured…';