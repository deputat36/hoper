const $ = id => document.getElementById(id);
const form = $('contribution-form');
const topic = $('contribution-topic');
const place = $('contribution-place');
const placeField = $('contribution-place-field');
const name = $('contribution-name');
const nameField = $('contribution-name-field');
const details = $('contribution-message');
const source = $('contribution-source');
const author = $('contribution-photo-author');
const photoDate = $('contribution-photo-date');
const rights = $('contribution-photo-rights');
const permission = $('contribution-permission');
const photoHint = $('contribution-photo-hint');
const panel = $('contribution-result');
const text = $('contribution-text');
const status = $('contribution-status');
let draft;

const params = new URLSearchParams(location.search);
const choose = (select, value) => {
  if (value && [...select.options].some(option => option.value === value)) select.value = value;
};
choose(topic, params.get('topic'));
choose(place, params.get('place'));

function showFields() {
  const unlisted = topic.value === 'new' || topic.value === 'partner';
  const isPhoto = topic.value === 'photo';
  const needsPermission = isPhoto && rights.value === 'permission';
  $('contribution-photo-fields').hidden = !isPhoto;
  for (const field of [author, photoDate, rights]) field.disabled = !isPhoto;
  author.required = rights.required = source.required = isPhoto;
  $('contribution-permission-field').hidden = !needsPermission;
  permission.disabled = !needsPermission;
  permission.required = needsPermission;
  details.required = !isPhoto;
  details.minLength = isPhoto ? 0 : 5;
  $('contribution-message-label').textContent = isPhoto ? 'Что видно на снимке (по желанию)' : 'Что изменилось или что предлагаете';
  $('contribution-source-label').textContent = isPhoto ? 'Ссылка на снимок' : 'Ссылка на источник (по желанию)';
  photoHint.textContent = isPhoto ? place.selectedOptions[0]?.dataset.photoHint || '' : '';
  photoHint.hidden = !photoHint.textContent;
  placeField.hidden = unlisted;
  place.disabled = unlisted;
  place.required = !unlisted;
  nameField.hidden = !unlisted;
  name.disabled = !unlisted;
  name.required = unlisted;
}

function discardOutput() {
  panel.hidden = true;
  draft = undefined;
  status.textContent = '';
}

form.addEventListener('input', () => {
  for (const field of [source, details, name, author, permission]) field.setCustomValidity('');
  discardOutput();
});
for (const field of [topic, place, rights]) field.addEventListener('change', showFields);

function webLink(field) {
  const value = field.value.trim();
  if (!value && !field.required) return '';
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // Invalid input uses the same message as an unsupported protocol.
  }
  field.setCustomValidity('Укажите ссылку, которая начинается с https:// или http://.');
  field.reportValidity();
  return null;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const isPhoto = topic.value === 'photo';
  const message = details.value.trim();
  const itemName = name.disabled ? place.selectedOptions[0].textContent : name.value.trim();
  if (!itemName || (!name.disabled && itemName.length < 2) || (!isPhoto && message.length < 5)) {
    const empty = !name.disabled && itemName.length < 2 ? name : details;
    empty.setCustomValidity('Дополните это поле.');
    empty.reportValidity();
    return;
  }
  const evidence = webLink(source);
  if (evidence === null) return;
  let photo;
  if (isPhoto) {
    if (!author.value.trim()) {
      author.setCustomValidity('Укажите имя автора фотографии.');
      author.reportValidity();
      return;
    }
    const permissionUrl = permission.disabled ? '' : webLink(permission);
    if (permissionUrl === null) return;
    photo = {
      author: author.value.trim(), takenAt: photoDate.value.trim() || null,
      rights: rights.value, permissionUrl: permissionUrl || null
    };
  }
  const id = place.disabled ? '' : place.value;
  const itemUrl = id ? new URL('/mesta/' + id + '/', location.origin).href : '';
  draft = {
    format: 'prikhoperye-contribution-v1', topic: topic.value,
    placeId: id || null, itemName, itemUrl: itemUrl || null,
    details: message, source: evidence || null, createdAt: new Date().toISOString(),
    ...(photo ? { photo } : {})
  };
  text.value = [
    'Предложение для путеводителя «Прихопёрье»',
    topic.selectedOptions[0].textContent,
    itemName,
    itemUrl,
    '',
    message,
    evidence,
    ...(photo ? [
      'Автор фото — ' + photo.author,
      photo.takenAt ? 'Дата съёмки — ' + photo.takenAt : '',
      rights.selectedOptions[0].textContent,
      photo.permissionUrl || ''
    ] : [])
  ].filter((line, i) => line || i === 4).join('\n');
  panel.hidden = false;
  $('contribution-result-title').focus();
});

$('contribution-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(text.value);
    status.textContent = 'Текст скопирован. Вставьте его в Яндекс Форму.';
  } catch {
    text.focus();
    text.select();
    status.textContent = 'Текст выделен. Скопируйте его из поля, затем откройте Яндекс Форму.';
  }
});

const shareButton = $('contribution-share');
if (typeof navigator.share === 'function') {
  shareButton.hidden = false;
  shareButton.addEventListener('click', async () => {
    if (!draft) return;
    status.textContent = '';
    try {
      await navigator.share({ text: text.value });
    } catch (error) {
      if (error.name !== 'AbortError') {
        status.textContent = 'Не удалось открыть отправку. Попробуйте скопировать текст.';
      }
    }
  });
}

$('contribution-download').addEventListener('click', () => {
  if (!draft) return;
  const file = new Blob([JSON.stringify(draft, null, 2) + '\n'], {type: 'application/json'});
  const url = URL.createObjectURL(file);
  const download = document.createElement('a');
  download.href = url;
  download.download = 'prikhoperye-' + (draft.placeId || draft.topic) + '.json';
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

showFields();
form.hidden = false;
if (location.hash === '#contribution-form') form.scrollIntoView();
