import { installVkVideoPlayers } from './vk-videos.js?v=authors-1';
installVkVideoPlayers(document);
import { bookmarkKey, stopKey, readIds, writeIds } from './trip.js';

const buttons = [...document.querySelectorAll('[data-guide-trip], [data-guide-plan], [data-guide-save]')];
const storage = () => localStorage;
const toast = document.getElementById('guide-toast');
const shareButton = document.querySelector('[data-guide-share]');
// A place card gets a contextual planner link only while its stop is selected.
// Keep the existing permanent link on trail pages instead of duplicating it.
const placePlannerLinks = new Map();
for (const button of buttons) {
  if (!button.matches('.place-page [data-guide-trip]')) continue;
  const actions = button.closest('.guide-actions');
  if (!actions || actions.querySelector('a[href="/#planner"]')) continue;
  const link = document.createElement('a');
  link.href = '/#planner';
  link.className = 'button outline';
  link.textContent = 'Открыть мой маршрут';
  link.hidden = true;
  link.dataset.guidePlannerLink = '';
  actions.append(link);
  placePlannerLinks.set(button, link);
}
let timer;

function announce(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { toast.hidden = true; }, 2200);
}

function idsFor(button) {
  return (button.dataset.guidePlan || button.dataset.guideTrip || button.dataset.guideSave).split(',');
}

function keyFor(button) {
  return button.dataset.guideSave ? bookmarkKey : stopKey;
}

function sync() {
  for (const button of buttons) {
    const ids = readIds(storage, keyFor(button));
    const selected = idsFor(button).every(id => ids.includes(id));
    const label = button.querySelector('span');
    button.hidden = false;
    if (button.dataset.guidePlan) {
      button.disabled = selected;
      label.textContent = selected ? 'Остановки добавлены' : 'Добавить остановки';
    } else {
      button.setAttribute('aria-pressed', String(selected));
      if (button.dataset.guideSave) {
        const title = selected ? 'Убрать из избранного' : 'В избранное';
        button.title = title;
        button.setAttribute('aria-label', title);
      } else {
        label.textContent = selected ? 'В маршруте — убрать' : 'В маршрут';
        const plannerLink = placePlannerLinks.get(button);
        if (plannerLink) plannerLink.hidden = !selected;
      }
    }
  }
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    const key = keyFor(button);
    const before = readIds(storage, key);
    const ids = idsFor(button);
    const remove = !button.dataset.guidePlan && before.includes(ids[0]);
    const after = remove ? before.filter(id => id !== ids[0]) : [...new Set([...before, ...ids])];
    let message = 'Браузер не сохранил список';
    if (writeIds(storage, key, after)) {
      sync();
      if (button.dataset.guideSave) message = remove ? 'Место убрано из избранного' : 'Место в избранном';
      else message = remove ? 'Остановка убрана' : 'Остановка добавлена в план';
    }
    announce(message);
  });
}

if (shareButton && (navigator.share || navigator.clipboard?.writeText)) {
  shareButton.hidden = false;
  shareButton.addEventListener('click', async () => {
    const link = document.querySelector('link[rel="canonical"]')?.href || location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: document.querySelector('h1').textContent, url: link });
        return;
      }
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(link);
      announce('Ссылка скопирована');
    } catch {
      announce('Скопируйте адрес страницы из строки браузера');
    }
  });
}
window.addEventListener('storage', sync);
window.addEventListener('pageshow', sync);
sync();

const insightPlaceId = document.querySelector('.place-page [data-guide-trip]')?.dataset.guideTrip;
if (insightPlaceId) {
  import('./data/place-insights-context.js?v=insights-v1').then(async ({default:context})=>{
    if (!Object.hasOwn(context,insightPlaceId)) return;
    const {renderPlaceInsights} = await import('./place-insights.js?v=feature-condition-1');
    const nav = document.querySelector('.place-sections');
    let current = document.querySelector('[data-place-insights]');
    if (!nav && !current) return;
    const refresh = () => {
      const markup = renderPlaceInsights(context[insightPlaceId]);
      if (!markup) { if(current) current.hidden=true; return; }
      const template = document.createElement('template');
      template.innerHTML = markup;
      const element = template.content.firstElementChild;
      if (!element || current?.outerHTML===element.outerHTML) return;
      if (current) current.replaceWith(element);
      else nav.after(element);
      current=element;
      if (nav && !nav.querySelector('a[href="#insights-h"]')) {
        const link=document.createElement('a');link.href='#insights-h';link.textContent='Условия и удобства';nav.append(link);
      }
    };
    refresh();
    window.addEventListener('pageshow',refresh);
  }).catch(()=>{ /* Existing dated facts remain available. */ });
}
