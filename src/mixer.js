// The mixer sits outside the game screen, including while a flight is paused.
window.SkyMixer = (() => {
  'use strict';
  const {icon} = Art;
  const active = () => !!dialog?.open;
  let dialog, command, track = 0;

  function volume(id, label) {
    const channel = id==='music' ? 'la musique' : 'les bruitages';
    return `<div class="mixLevel">
      <label for="mix-${id}">${label}</label><output for="mix-${id}"></output>
      <button class="pixel square" aria-label="Baisser ${channel}">−</button>
      <input type="range" id="mix-${id}" min="0" max="100" step="5">
      <button class="pixel square" aria-label="Monter ${channel}">+</button>
    </div>`;
  }

  function open({audio, muted, onMute, onClose}) {
    if (dialog) return;
    const {tracks} = audio;
    let playing = false;
    dialog = document.createElement('dialog');
    dialog.className = 'skyMixer';
    dialog.setAttribute('aria-labelledby', 'mixTitle');
    dialog.innerHTML = `
      <header><h2 id="mixTitle">Réglages audio</h2>
        <button class="pixel square mixMute"></button>
      </header>
      ${volume('music','Musique')}
      ${volume('effects','Bruitages')}
      <div class="mixPlayer">
        <label class="mixTrack">
          <svg class="mixTape" viewBox="0 0 34 22" shape-rendering="crispEdges" aria-hidden="true">
            <path fill="#4079ba" d="M1 0h32v1h1v20h-1v1H1v-1H0V1h1z"/>
            <path fill="#a2dcff" d="M1 0h32v1h1v18H0V1h1z"/>
            <path fill="#17437f" d="M1 2h32v16H1zM6 17h22v2h1v3H5v-3h1z"/>
            <path fill="#ffb632" d="M3 3h28v12H3z"/>
            <path fill="#fff5c3" d="M3 3h28v3H3zM3 7h28v1H3z"/>
            <path fill="#041338" d="M7 8h20v1h1v4h-1v1H7v-1H6V9h1zM9 19h2v2H9zM23 19h2v2h-2z"/>
            <path fill="#4579aa" d="M13 10h8v2h-8z"/>
            <path class="mixReels" fill="#c9f4ff" d="M8 9h3v1h1v2h-1v1H8v-1H7v-2h1zM23 9h3v1h1v2h-1v1h-3v-1h-1v-2h1z"/>
            <path fill="#041338" d="M9 10h1v2H9zM24 10h1v2h-1z"/>
          </svg>
          <span aria-live="polite"><small></small><strong></strong></span>
          ${icon('left')}
          <select aria-label="Choisir une piste"></select>
        </label>
        <div class="mixTransport">
          <button class="pixel mixPrev" aria-label="Piste précédente">${icon('next')}</button>
          <button class="pixel mixPlay"></button>
          <button class="pixel mixNext" aria-label="Piste suivante">${icon('next')}</button>
        </div>
      </div>
      <button class="pixel mixClose">${icon('check')}Fermer</button>`;
    const find = selector => dialog.querySelector(selector);
    const mute = find('.mixMute'), close = find('.mixClose'), play = find('.mixPlay');
    const select = find('select'), prev = find('.mixPrev'), next = find('.mixNext');
    const music = find('#mix-music'), effects = find('#mix-effects');

    function renderMute() {
      mute.innerHTML = icon(muted ? 'mute' : 'sound');
      mute.title = muted ? 'Activer le son' : 'Couper le son';
      mute.setAttribute('aria-label', mute.title);
    }
    function setMute(value) {
      if (muted === value) return;
      muted = value;
      onMute(muted);
      renderMute();
    }
    function preview(enabled) {
      playing = enabled;
      if (playing) setMute(false);
      audio.preview(playing ? tracks[track].id : null);
      renderPlay();
    }
    function renderPlay() {
      play.innerHTML = playing ? icon('pause')+'Arrêter' : icon('play')+'Écouter';
      dialog.classList.toggle('listening',playing);
    }
    function choose(index) {
      track = (index + tracks.length) % tracks.length;
      select.selectedIndex = track;
      find('small').textContent = tracks[track].label;
      find('strong').textContent = tracks[track].title;
      if (playing) audio.preview(tracks[track].id);
    }
    function finish() { dialog.close(); }
    dialog.onclose = () => {
      dialog.remove();
      dialog = command = null;
      audio.preview(null);
      onClose();
    };
    close.onclick = finish;
    mute.onclick = () => {
      if (playing) preview(false);
      setMute(!muted);
    };
    play.onclick = () => preview(!playing);
    next.onclick = () => choose(track+1);
    prev.onclick = () => choose(track-1);
    for (const t of tracks) select.add(new Option(t.label+' · '+t.title, t.id));
    select.onchange = () => choose(select.selectedIndex);
    renderMute();
    renderPlay();
    choose(track);

    const levels = audio.levels();
    for (const [bus, input] of Object.entries({music, effects})) {
      const row = input.parentElement;
      const refresh = () => {
        row.querySelector('output').value = input.value+' %';
        input.style.setProperty('--level', input.value+'%');
        input.setAttribute('aria-valuetext', input.value+' %');
      };
      input.value = levels[bus];
      input.oninput = () => {
        refresh();
        audio.setLevel(bus, input.valueAsNumber);
        if (input.valueAsNumber) setMute(false);
      };
      input.onchange = () => { if (bus==='effects') audio.example(); };
      input.previousElementSibling.onclick = () => adjust(input,-1);
      input.nextElementSibling.onclick = () => adjust(input,1);
      refresh();
    }
    function adjust(input, direction) {
      const before = input.value;
      input.stepUp(direction);
      if (before===input.value) return;
      input.oninput();
      input.onchange();
    }

    // Keep tab order native. The D-pad and arrow keys move between rows.
    const rows = [mute, music, effects, play, close];
    command = action => {
      if (action==='back'||action==='pause') return finish();
      const focused = document.activeElement;
      const row = focused.closest('.mixLevel')?.querySelector('input')
        || (focused.closest('.mixPlayer') ? play : focused);
      const i = rows.indexOf(row);
      const direction = action==='left'||action==='up' ? -1 : 1;
      if (action==='up'||action==='down') rows[(i+direction+rows.length)%rows.length].focus();
      else if (action==='left'||action==='right') {
        if (row===play) choose(track+direction);
        if (row===music||row===effects) adjust(row,direction);
      } else if (action==='confirm') {
        if (row===effects) {setMute(false);audio.example();}
        else if (row===music||row===play) play.click();
        else row.click();
      }
    };
    dialog.onkeydown = e => {
      if (e.target===select || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        command(e.key.slice(5).toLowerCase());
      } else if ((e.key==='Enter'||e.key===' ') && e.target.tagName==='INPUT') {
        e.preventDefault();
        if (!e.repeat) command('confirm');
      }
    };
    music.autofocus = true;
    document.body.append(dialog);
    dialog.showModal();
  }
  return {open, active, command:action => { if (active()) command(action); }};
})();
