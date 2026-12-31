// The page's own stylesheet. Colours come from RightPlace's theme (--foreground, --background, ...),
// so the page follows light and dark. Orange (--hp-live) means "this came from the device" and is
// used for nothing else.

export const STYLES = `
.hp,.hp-layer{--hp-fg:var(--foreground,#fafafa);--hp-bg:var(--background,#18181b);--hp-soft:color-mix(in oklab,var(--hp-fg) 74%,transparent);
 --hp-line:color-mix(in oklab,var(--hp-fg) 12%,transparent);--hp-edge:color-mix(in oklab,var(--hp-fg) 22%,transparent);
 --hp-tint:color-mix(in oklab,var(--hp-fg) 7%,transparent);--hp-pick:color-mix(in oklab,var(--hp-fg) 13%,transparent);
 --hp-card:color-mix(in oklab,var(--hp-fg) 6%,var(--hp-bg));--hp-amber:#f59e0b;--hp-live:#f08a24;--hp-live-soft:rgba(240,138,36,.2);--hp-on:#22a06b}
.hp{container:hp/inline-size;position:relative;height:100%;min-height:0;display:flex;flex-direction:column;color:var(--hp-fg);background:var(--hp-bg);line-height:1.45}
.hp *{box-sizing:border-box;min-width:0}
.hp [hidden]{display:none!important}
:where(.hp,.hp-layer) :where(button,input){font:inherit;color:inherit}
:where(.hp,.hp-layer) :where(button){cursor:pointer;border:0;background:none;padding:0;text-align:left}
:where(.hp,.hp-layer) button:disabled{cursor:default;opacity:.7}
:where(.hp) :where(p,h1,h2,h3,ul,dl,dd){margin:0;padding:0}
:where(.hp) :where(h1,h2,h3){font-weight:600}
:where(.hp,.hp-layer) :where(svg){display:block;flex:none}
.hp-soft{color:var(--hp-soft)}
.hp-num{font-variant-numeric:tabular-nums}
.hp-grow{flex:1}
.hp-col{display:flex;flex-direction:column;min-height:0}

.hp-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:30px;padding:0 12px;border:1px solid var(--hp-edge);border-radius:7px;font-weight:500;white-space:nowrap}
.hp-btn:hover:not(:disabled){background:var(--hp-tint)}
.hp-btn--main{border-color:transparent;background:var(--primary,var(--hp-fg));color:var(--primary-foreground,var(--hp-bg))}
.hp-btn--main:hover:not(:disabled){background:var(--primary,var(--hp-fg));filter:brightness(1.08)}
.hp-btn--lg{height:36px;padding:0 18px}
.hp-btn--danger{border-color:transparent;background:var(--destructive,#dc2626);color:#fff}
.hp-btn--danger:hover:not(:disabled){background:var(--destructive,#dc2626)}
.hp-link{text-decoration:underline;text-underline-offset:3px;text-decoration-color:color-mix(in oklab,currentColor 40%,transparent)}
.hp-link:hover{text-decoration-color:currentColor}
.hp-tool{display:grid;place-items:center;width:28px;height:28px;border-radius:6px}
.hp-tool:hover{background:var(--hp-tint)}
.hp-pick{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 9px 0 11px;border:1px solid var(--hp-line);border-radius:7px;white-space:nowrap}
.hp-pick:hover:not(:disabled){background:var(--hp-tint)}
.hp-in{height:30px;width:100%;padding:0 10px;border:1px solid var(--hp-line);border-radius:7px;background:color-mix(in oklab,var(--hp-fg) 4%,transparent)}
.hp-in::placeholder{color:var(--hp-soft)}
.hp-seg{display:inline-flex;padding:2px;border-radius:7px;background:var(--hp-tint)}
.hp-seg button{height:24px;padding:0 10px;border-radius:5px}
.hp-seg button[aria-pressed=true]{background:var(--hp-pick)}
.hp-field{display:grid;gap:4px}
.hp-field>span{color:var(--hp-soft)}
.hp-sw{position:relative;width:30px;height:17px;border-radius:9px;background:color-mix(in oklab,var(--hp-fg) 30%,transparent);flex:none}
.hp-sw::after{content:"";position:absolute;left:2px;top:2px;width:13px;height:13px;border-radius:50%;background:#fff}
.hp-sw[aria-checked=true]{background:var(--hp-on)}
.hp-sw[aria-checked=true]::after{left:15px}

.hp-wire{display:flex;align-items:center;min-height:52px;padding:9px 16px;border-bottom:1px solid var(--hp-line)}
.hp-wire__step{display:flex;align-items:center;gap:8px;white-space:nowrap;flex:0 1 auto}
.hp-wire__label{overflow:hidden;text-overflow:ellipsis}
button.hp-wire__label{display:flex;align-items:center;gap:5px}
.hp-wire__step--todo,.hp-wire__step--unknown{color:var(--hp-soft)}
.hp-wire__step--next{font-weight:500}
.hp-wire__step:nth-of-type(3){flex:none}
.hp-wire__line{flex:0 100 44px;min-width:10px;height:2px;margin:0 10px;background:color-mix(in oklab,var(--hp-fg) 16%,transparent)}
.hp-wire__line--on{background:color-mix(in oklab,var(--hp-fg) 80%,transparent)}
.hp-wire__line--live{background:var(--hp-live)}
.hp-wire__end{flex:none;margin-left:auto;padding-left:12px;display:flex;align-items:center;gap:6px}
.hp-node{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;flex:none;border:1.5px solid color-mix(in oklab,var(--hp-fg) 30%,transparent);font-size:12px;font-weight:600;line-height:1}
.hp-node--done{border-color:transparent;background:color-mix(in oklab,var(--hp-fg) 80%,var(--hp-bg));color:var(--hp-bg)}
.hp-node--next{border-color:var(--hp-fg)}
.hp-node--unknown{border-style:dashed}
.hp-node--live{border-color:var(--hp-live);background:var(--hp-live-soft)}
.hp-node--live::after{content:"";width:8px;height:8px;border-radius:50%;background:var(--hp-live)}
.hp-node--broken{border-color:var(--hp-amber);color:var(--hp-amber)}
.hp-node--busy{border-color:color-mix(in oklab,var(--hp-fg) 25%,transparent);border-top-color:var(--hp-fg);animation:hp-turn .9s linear infinite}
@keyframes hp-turn{to{transform:rotate(1turn)}}

.hp-notice{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:9px 16px;border-bottom:1px solid var(--hp-line);background:rgba(245,158,11,.09)}
.hp-notice>svg{color:var(--hp-amber)}
.hp-notice__text{flex:1 1 260px}
.hp-notice__more{flex-basis:100%;padding-left:28px;color:var(--hp-soft);overflow-wrap:anywhere}
.hp-notice__more b{color:var(--hp-fg);font-weight:500}

.hp-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column}
.hp-frozen{filter:saturate(.15) brightness(.8)}

.hp-stage{flex:1;display:grid;place-content:center;justify-items:center;gap:6px;padding:26px 20px 34px;text-align:center}
.hp-stage__art{color:color-mix(in oklab,var(--hp-fg) 34%,transparent);margin-bottom:16px}
.hp-stage h2{font-size:20px;line-height:1.3;text-wrap:balance}
.hp-stage p{max-width:52ch;color:var(--hp-soft);text-wrap:balance}
.hp-stage__opts{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:14px;text-align:left}
.hp-stage__go{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:16px;margin-top:16px}
.hp-bones{display:grid;gap:10px;padding:26px;width:min(520px,100%);margin:auto}
.hp-bones i{height:12px;border-radius:6px;background:color-mix(in oklab,var(--hp-fg) 9%,transparent);animation:hp-bone 1.6s ease-in-out infinite}
@keyframes hp-bone{50%{opacity:.7}}

.hp-act{border-top:1px solid var(--hp-line);flex:none}
.hp-act__bar{display:flex;align-items:center;gap:8px;height:var(--toolbar-height,32px);padding:0 8px 0 10px}
.hp-act__open{display:flex;align-items:center;gap:7px;flex:1;height:100%}
.hp-act__last{flex:1;color:var(--hp-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hp-act__list{height:168px;overflow:auto;padding:2px 16px 10px}
.hp-act__row{display:grid;grid-template-columns:72px 1fr;gap:10px;padding:2px 0}
.hp-act__row time{color:var(--hp-soft)}
.hp-act__row--err>span::before{content:"";display:inline-block;width:6px;height:6px;margin-right:7px;border-radius:50%;background:var(--hp-amber);vertical-align:2px}

.hp-split{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 286px}
.hp-split>*{min-height:0}
.hp-side{border-left:1px solid var(--hp-line);padding:16px;overflow:auto;display:flex;flex-direction:column;gap:18px}
.hp-side>*,.hp-usbwork>*{flex:none}
.hp-big{font-size:44px;line-height:1;font-weight:500;letter-spacing:-.02em}
.hp-facts{display:grid;gap:7px}
.hp-facts div{display:flex;justify-content:space-between;gap:12px}
.hp-facts dt{color:var(--hp-soft)}
.hp-facts dd{text-align:right;overflow-wrap:anywhere}
.hp-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 16px;border-bottom:1px solid var(--hp-line)}
.hp-bar--foot{border-bottom:0;border-top:1px solid var(--hp-line)}
.hp-byte{display:inline-block;width:2.5ch;text-align:center;border-radius:3px}
.hp-byte--hot{background:var(--hp-live-soft);color:var(--hp-live)}
.hp-hex{display:grid;gap:1px}
.hp-hex div{display:flex;gap:14px;white-space:nowrap}
.hp-hex .hp-hex__at{width:4.4ch;color:var(--hp-soft)}

.hp-cam{display:flex;flex-direction:column;background:#000}
.hp-cam__pic{flex:1;min-height:180px;display:grid;place-items:center;overflow:hidden}
.hp-cam__pic img{max-width:100%;max-height:100%;width:auto;height:100%;object-fit:contain}
.hp-cam__strip{height:58px;border-top:1px solid var(--hp-line);padding:7px 16px 6px;background:var(--hp-bg)}
.hp-cam__strip canvas{width:100%;height:100%;display:block}

.hp-pad{display:grid;place-items:center;padding:14px;overflow:hidden}
.hp-pad svg{width:100%;height:100%;max-height:520px}
.hp-pad__body{fill:color-mix(in oklab,var(--hp-fg) 8%,var(--hp-bg));stroke:color-mix(in oklab,var(--hp-fg) 26%,transparent);stroke-width:2}
.hp-pad__key{fill:color-mix(in oklab,var(--hp-fg) 16%,var(--hp-bg));stroke:color-mix(in oklab,var(--hp-fg) 24%,transparent);stroke-width:1.5}
.hp-pad__key--lit{fill:var(--hp-live);stroke:#ffc488}
.hp-pad__fill{fill:var(--hp-live)}
.hp-pad__well{fill:color-mix(in oklab,var(--hp-fg) 3%,var(--hp-bg));stroke:color-mix(in oklab,var(--hp-fg) 22%,transparent);stroke-width:1.5}
.hp-pad__trail{fill:none;stroke:var(--hp-live);stroke-width:1.6;opacity:.75}
.hp-pad text{fill:var(--hp-soft);font-size:12px;text-anchor:middle}
.hp-axis{display:grid;grid-template-columns:minmax(52px,auto) 1fr 46px;align-items:center;gap:9px;min-height:22px}
.hp-axis__rail{position:relative;height:4px;border-radius:2px;background:var(--hp-line)}
.hp-axis__rail--mid::before{content:"";position:absolute;left:50%;top:-3px;width:1px;height:10px;background:color-mix(in oklab,var(--hp-fg) 35%,transparent)}
.hp-axis__rail i{position:absolute;top:0;height:4px;background:var(--hp-live);border-radius:2px}
.hp-axis b{font-weight:400;text-align:right}
.hp-keys{display:flex;flex-wrap:wrap;gap:4px}
.hp-keys span{padding:1px 7px;border-radius:5px;background:var(--hp-tint);color:var(--hp-soft)}
.hp-keys span.hp-lit{background:var(--hp-live);color:#1c1003}

.hp-tbl{width:100%;border-collapse:collapse}
.hp-tbl th{position:sticky;top:0;z-index:1;padding:6px 10px;text-align:left;font-weight:400;color:var(--hp-soft);background:var(--hp-bg);box-shadow:inset 0 -1px var(--hp-line)}
.hp-tbl td{padding:4px 10px;white-space:nowrap}
.hp-tbl th:first-child,.hp-tbl td:first-child{padding-left:16px}
.hp-tbl tr[tabindex]{cursor:pointer}
.hp-tbl tr[tabindex]:hover{background:color-mix(in oklab,var(--hp-fg) 4%,transparent)}
.hp-tbl tr[aria-selected=true]{background:var(--hp-pick)}
.hp-dec{display:grid;gap:14px}
.hp-dec__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(34px,1fr));gap:5px}
.hp-dec__grid span{display:grid;place-items:center;height:34px;border-radius:6px;background:var(--hp-tint);color:var(--hp-soft)}
.hp-dec__grid span.hp-lit{background:var(--hp-live);color:#1c1003;font-weight:600}
.hp-send{display:grid;gap:8px;border-top:1px solid var(--hp-line);padding-top:16px}
.hp-send__row{display:flex;gap:8px;align-items:end}

.hp-term{flex:1;min-height:120px;overflow:auto;padding:12px 16px;background:#000;color:#ececec;white-space:pre-wrap;overflow-wrap:anywhere}
.hp-term__out{color:#a9a9b2}
.hp-lamp{display:flex;align-items:center;gap:8px;height:26px}
.hp-lamp i{width:9px;height:9px;border-radius:50%;background:color-mix(in oklab,var(--hp-fg) 16%,transparent)}
.hp-lamp i.hp-lit{background:var(--hp-live)}

.hp-tree{overflow:auto;padding:8px}
.hp-tree__row{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:3px 8px;border-radius:6px;cursor:pointer}
.hp-tree__row:hover{background:color-mix(in oklab,var(--hp-fg) 5%,transparent)}
.hp-tree__row[aria-selected=true]{background:var(--hp-pick)}
.hp-tree__t{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hp-tree__row .hp-btn{height:24px;padding:0 9px}
.hp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:10px;align-items:end}
.hp-usbwork{border-left:1px solid var(--hp-line);padding:16px;overflow:auto;display:flex;flex-direction:column;gap:14px}
.hp-usbwork h2{font-size:16px}

.hp-dots{display:grid;grid-template-columns:repeat(30,1fr);gap:3px}
.hp-dots i{aspect-ratio:1;border-radius:50%;background:color-mix(in oklab,var(--hp-fg) 15%,transparent)}
.hp-dots i.hp-used{background:color-mix(in oklab,var(--hp-fg) 80%,transparent)}
.hp-filetext{max-height:230px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;padding:10px;border-radius:7px;background:#000;color:#ececec}

.hp-duo{flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr}
.hp-duo>section{display:flex;flex-direction:column;min-height:0;container:hphalf/inline-size}
.hp-duo>section+section{border-left:1px solid var(--hp-line)}
.hp-duo h2{padding:12px 16px 0;font-size:16px}
.hp-duo__in{flex:1;min-height:220px;display:flex;flex-direction:column}
.hp-msgs{flex:1;min-height:0;overflow:auto;padding:8px 0}
.hp-msg{display:grid;grid-template-columns:18px 1fr auto;gap:8px;padding:3px 16px;align-items:start}
.hp-msg--in svg{color:var(--hp-live)}
.hp-msg--out svg{color:var(--hp-soft)}
.hp-msg p{overflow-wrap:anywhere;white-space:pre-wrap}
.hp-chip{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 4px 0 10px;border-radius:13px;background:var(--hp-tint)}
.hp-chip .hp-tool{width:20px;height:20px}

.hp-ov{padding:26px 24px 30px;max-width:1060px;width:100%;margin:0 auto}
.hp-ov h1{font-size:24px;line-height:1.25;text-wrap:balance}
.hp-ov__grid{display:grid;grid-template-columns:minmax(170px,1.3fr) minmax(300px,2fr) minmax(90px,.8fr) 170px;margin-top:22px}
.hp-ov__top{display:flex;align-items:center;justify-content:space-between;gap:16px}
.hp-ov__head{padding:0 0 8px;color:var(--hp-soft)}
.hp-ov__steps{display:grid;grid-template-columns:repeat(3,1fr)}
.hp-ov__steps span{text-align:center}
.hp-ov__row{display:grid;grid-column:1/-1;grid-template-columns:subgrid}
.hp-ov__cell{display:flex;align-items:center;min-height:62px;border-top:1px solid var(--hp-line)}
.hp-ov__name{gap:12px;width:100%}
.hp-ov__name:hover b{text-decoration:underline;text-underline-offset:3px}
.hp-ov__name b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hp-ov__name small{display:block;font-size:inherit;color:var(--hp-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hp-ov__name>span{overflow:hidden}
.hp-ov__wire{position:relative;display:grid;grid-template-columns:repeat(3,1fr);width:100%}
.hp-ov__wire>div{position:relative;display:grid;place-items:center}
.hp-ov__wire>div::before{content:"";position:absolute;right:calc(50% + 10px);width:calc(100% - 20px);height:2px;background:color-mix(in oklab,var(--hp-fg) 14%,transparent)}
.hp-ov__wire>div:first-child::before{width:calc(50% - 10px)}
.hp-ov__wire>div.hp-on::before{background:color-mix(in oklab,var(--hp-fg) 80%,transparent)}
.hp-ov__wire>div.hp-live::before{background:var(--hp-live)}
.hp-ov__sig{padding:0 14px;color:var(--hp-soft)}
.hp-ov__sig b{font-weight:500;color:var(--hp-live)}
.hp-ov__do{justify-content:flex-end;gap:6px}
.hp-pickers{overflow:auto;padding:8px}
.hp-picker{display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:6px 12px;border-radius:7px;text-align:left}
.hp-picker:hover:not(:disabled){background:var(--hp-tint)}
.hp-picker>span{flex:1;min-width:0}
.hp-picker b,.hp-picker small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hp-picker b{font-weight:500}
.hp-picker small{font-size:inherit;color:var(--hp-soft)}
.hp-win__foot{display:grid;gap:12px}
.hp-pickers+.hp-win__foot{border-top:1px solid var(--hp-line)}
.hp-win__go{display:flex;align-items:center;justify-content:flex-end;gap:16px}

.hp-shade{position:absolute;inset:0;z-index:20;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.6)}
.hp-win{display:flex;flex-direction:column;width:min(460px,100%);max-height:100%;border:1px solid var(--hp-edge);border-radius:12px;background:var(--hp-card);box-shadow:0 22px 60px rgba(0,0,0,.5)}
.hp-win header{display:flex;align-items:center;gap:8px;padding:14px 12px 12px 20px;border-bottom:1px solid var(--hp-line)}
.hp-win h2{flex:1;font-size:16px}
.hp-win__in{overflow:auto;padding:16px 20px}
.hp-win--small{width:min(400px,100%);padding:20px}
.hp-two{display:flex;gap:8px;margin-top:16px}
.hp-two .hp-btn{flex:1;height:34px}
.hp-menu{position:fixed;z-index:40;min-width:180px;max-width:340px;max-height:60vh;overflow:auto;padding:4px;border:1px solid var(--hp-edge);border-radius:9px;background:var(--hp-card);color:var(--hp-fg);box-shadow:0 14px 40px rgba(0,0,0,.45)}
.hp-menu button{display:flex;align-items:center;gap:8px;width:100%;min-height:30px;padding:4px 10px;border-radius:6px}
.hp-menu button:hover,.hp-menu button:focus-visible{background:var(--hp-pick)}
.hp-menu button span{flex:1}
.hp-menu button small{font-size:inherit;color:var(--hp-soft)}
.hp-menu hr{border:0;height:1px;margin:4px 8px;background:var(--hp-line)}
.hp-toast{position:absolute;left:50%;bottom:50px;transform:translateX(-50%);z-index:30;padding:8px 14px;border-radius:8px;background:var(--primary,var(--hp-fg));color:var(--primary-foreground,var(--hp-bg));font-weight:500;max-width:calc(100% - 32px)}
.hp-fallback{display:flex;flex-wrap:wrap;gap:4px;padding:6px 10px;border-bottom:1px solid var(--hp-line)}
.hp-fallback button{height:26px;padding:0 10px;border-radius:6px}
.hp-fallback button[aria-current=true]{background:var(--hp-pick)}

@container hp (max-width:760px){
 .hp-split,.hp-duo{display:flex;flex-direction:column;flex:none}
 .hp-side,.hp-usbwork{border-left:0;border-top:1px solid var(--hp-line)}
 .hp-duo>section+section{border-left:0;border-top:1px solid var(--hp-line)}
 .hp-cam__pic{flex:none}.hp-cam__pic img{width:100%;height:auto;max-height:none}.hp-pad{height:330px}.hp-tree{flex:none}.hp-scroll{max-height:320px}
 .hp-ov{padding:20px 16px}.hp-ov__grid{grid-template-columns:minmax(130px,1fr) minmax(150px,1fr) auto}.hp-ov__sig{display:none}
 .hp-wire__step--done:first-child .hp-wire__label,.hp-wire__step--todo .hp-wire__label{display:none}
}
@container hphalf (max-width:560px){.hp-wire__step--done:first-child .hp-wire__label,.hp-wire__step--todo .hp-wire__label{display:none}.hp-wire{padding-right:8px}}
@container hp (max-width:480px){.hp-ov__steps span{font-size:0}.hp-ov__do .hp-btn{padding:0 8px}}
@media(prefers-reduced-motion:reduce){.hp-bones i,.hp-node--busy{animation:none}}
`;
