import '../lib/polyfills';
import { HeadContent, Scripts, createRootRoute, Link } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { getQueryClient } from '../lib/query-client';
import appCss from '../styles.css?url';

const THEME_INIT_SCRIPT = `(function(){try{
  var root=document.documentElement;
  function getLS(k,old){var v=window.localStorage.getItem(k);if(v!==null)return v;var lv=window.localStorage.getItem(old);if(lv!==null){try{window.localStorage.setItem(k,lv);window.localStorage.removeItem(old);}catch(e){}return lv;}return null;}
  var ds=getLS('mindspace:design_system','secondbrain:design_system')||'zine';
  root.setAttribute('data-design-system',ds);
  var sm=window.localStorage.getItem('theme');
  var mode=(sm==='light'||sm==='dark'||sm==='auto')?sm:(ds==='zine'?'light':'dark');
  var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;
  var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;
  var isDark=resolved==='dark';
  root.classList.remove('light','dark');
  root.classList.add(resolved);
  if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}
  root.style.colorScheme=resolved;
  if(!isDark) document.getElementById('mindspace-favicon').href='/mindspace-logo-light.svg';

  var sg=getLS('mindspace:theme_grain','secondbrain:theme_grain');
  if(sg===null||sg==='true'){root.setAttribute('data-grain','true')}else{root.removeAttribute('data-grain')}

  if(ds==='folio'||ds==='jelly'||ds==='zine'){return}

  function parseHex(h){
    var c=h.replace('#','');
    if(c.length===3)c=c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
    var n=parseInt(c,16);
    return isNaN(n)?{r:240,g:138,b:89}:{r:(n>>16)&255,g:(n>>8)&255,b:n&255};
  }
  function onAccent(r,g,b){
    var fn=function(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};
    var L=0.2126*fn(r)+0.7152*fn(g)+0.0722*fn(b);
    return L>0.32?'#0b0b0b':'#ffffff';
  }
  function rgbToHue(r,g,b){
    var rf=r/255,gf=g/255,bf=b/255;
    var max=Math.max(rf,gf,bf),min=Math.min(rf,gf,bf);
    var h=0,d=max-min;
    if(d!==0){
      if(max===rf)h=((gf-bf)/d+(gf<bf?6:0))/6;
      else if(max===gf)h=((bf-rf)/d+2)/6;
      else h=((rf-gf)/d+4)/6;
    }
    return Math.round(h*360);
  }

  var palType=getLS('mindspace:palette_type','secondbrain:palette_type')||'solid';
  root.setAttribute('data-palette', palType);
  var tint=getLS('mindspace:theme_tint','secondbrain:theme_tint')||'off';

  if(palType==='gradient'){
    var gradPresets={
      'arc-neon':[['#06B6D4','#8B5CF6'],['#0891B2','#7C3AED'],135],
      'northern-lights':[['#10B981','#06B6D4'],['#059669','#0891B2'],135],
      'sunset-boulevard':[['#F43F5E','#F59E0B'],['#E11D48','#D97706'],135],
      'deep-space':[['#6366F1','#A855F7'],['#4F46E5','#9333EA'],135],
      'cosmic-fusion':[['#EC4899','#3B82F6'],['#DB2777','#2563EB'],135],
      'emerald-lime':[['#14B8A6','#84CC16'],['#0D9488','#65A30D'],135],
      'hyper-orange':[['#EF4444','#EAB308'],['#DC2626','#CA8A04'],135],
      'monochrome-metal':[['#94A3B8','#475569'],['#64748B','#334155'],135]
    };
    var gid=getLS('mindspace:gradient_id','secondbrain:gradient_id')||'arc-neon';
    var cFrom=getLS('mindspace:custom_gradient_from','secondbrain:custom_gradient_from');
    var cTo=getLS('mindspace:custom_gradient_to','secondbrain:custom_gradient_to');
    var cAngle=parseInt(getLS('mindspace:custom_gradient_angle','secondbrain:custom_gradient_angle')||'135',10);
    var fromHex,toHex,angle;
    if(gid==='custom'&&cFrom&&cTo){
      fromHex=cFrom;toHex=cTo;angle=isNaN(cAngle)?135:cAngle;
    }else{
      var p=gradPresets[gid]||gradPresets['arc-neon'];
      fromHex=isDark?p[0][0]:p[1][0];
      toHex=isDark?p[0][1]:p[1][1];
      angle=p[2]||135;
    }
    var rgb1=parseHex(fromHex),rgb2=parseHex(toHex);
    var hue1=rgbToHue(rgb1.r,rgb1.g,rgb1.b);
    var hue2=rgbToHue(rgb2.r,rgb2.g,rgb2.b);
    var gCss='linear-gradient('+angle+'deg,'+fromHex+','+toHex+')';
    root.style.setProperty('--gradient-from',fromHex);
    root.style.setProperty('--gradient-to',toHex);
    root.style.setProperty('--primary-gradient',gCss);
    root.style.setProperty('--primary',fromHex);
    root.style.setProperty('--primary-hover',toHex);
    root.style.setProperty('--on-primary',onAccent(rgb1.r,rgb1.g,rgb1.b));
    root.style.setProperty('--accent',fromHex);
    root.style.setProperty('--primary-soft','rgba('+rgb1.r+','+rgb1.g+','+rgb1.b+',0.14)');
    root.style.setProperty('--primary-border','rgba('+rgb1.r+','+rgb1.g+','+rgb1.b+',0.42)');

    if(tint!=='off'&&gid!=='monochrome-metal'){
      var isSubtle=tint==='subtle';
      if(isDark){
        var sat=isSubtle?18:32;
        root.style.setProperty('--background','linear-gradient('+angle+'deg,hsl('+hue1+','+sat+'%,4.8%),hsl('+hue2+','+sat+'%,3.8%))');
        root.style.setProperty('--surface','hsl('+hue1+','+Math.max(8,sat-4)+'%,6.8%)');
        root.style.setProperty('--surface-subtle','hsl('+hue1+','+Math.max(6,sat-6)+'%,10.8%)');
        root.style.setProperty('--surface-hover','hsl('+hue1+','+Math.max(6,sat-6)+'%,14.8%)');
      }else{
        var sat=isSubtle?20:35;
        root.style.setProperty('--background','linear-gradient('+angle+'deg,hsl('+hue1+','+sat+'%,98.2%),hsl('+hue2+','+sat+'%,96.2%))');
        root.style.setProperty('--surface','#FFFFFF');
        root.style.setProperty('--surface-subtle','hsl('+hue1+','+Math.max(10,sat-5)+'%,95.5%)');
        root.style.setProperty('--surface-hover','hsl('+hue1+','+Math.max(10,sat-5)+'%,92.5%)');
      }
    }
  }else{
    var solidPresets={'editorial-terracotta':['#f08a59','#bf4520'],'linear-blue':['#2F81F7','#0969DA'],'arc-cyan':['#06B6D4','#0891B2'],'zen-emerald':['#10B981','#059669'],'linear-indigo':['#6366F1','#4F46E5'],'amethyst-violet':['#8B5CF6','#7C3AED'],'sunset-amber':['#F59E0B','#D97706'],'ruby-rose':['#F43F5E','#E11D48'],'zinc-mono':['#94A3B8','#475569']};
    var aid=getLS('mindspace:theme_accent','secondbrain:theme_accent')||'editorial-terracotta';
    var cHex=getLS('mindspace:theme_custom_hex','secondbrain:theme_custom_hex');
    var hex=(aid==='custom'&&cHex)?cHex:(solidPresets[aid]?(isDark?solidPresets[aid][0]:solidPresets[aid][1]):(isDark?'#f08a59':'#bf4520'));
    var rgb=parseHex(hex);
    var hue=rgbToHue(rgb.r,rgb.g,rgb.b);
    root.style.setProperty('--primary',hex);
    root.style.setProperty('--on-primary',onAccent(rgb.r,rgb.g,rgb.b));
    root.style.setProperty('--accent',hex);
    root.style.setProperty('--gradient-from',hex);
    root.style.setProperty('--gradient-to',hex);
    root.style.setProperty('--primary-gradient',hex);
    root.style.setProperty('--primary-soft','rgba('+rgb.r+','+rgb.g+','+rgb.b+',0.12)');
    root.style.setProperty('--primary-border','rgba('+rgb.r+','+rgb.g+','+rgb.b+',0.42)');
    if(tint!=='off'&&aid!=='zinc-mono'){
      var isSubtle=tint==='subtle';
      if(isDark){
        var sat=isSubtle?18:30;
        root.style.setProperty('--background','hsl('+hue+','+sat+'%,4.5%)');
        root.style.setProperty('--surface','hsl('+hue+','+Math.max(10,sat-2)+'%,6.8%)');
        root.style.setProperty('--surface-subtle','hsl('+hue+','+Math.max(8,sat-4)+'%,10.8%)');
        root.style.setProperty('--surface-hover','hsl('+hue+','+Math.max(8,sat-4)+'%,14.8%)');
      }else{
        var sat=isSubtle?20:35;
        root.style.setProperty('--background','hsl('+hue+','+sat+'%,98.2%)');
        root.style.setProperty('--surface','#FFFFFF');
        root.style.setProperty('--surface-subtle','hsl('+hue+','+Math.max(10,sat-5)+'%,95.5%)');
        root.style.setProperty('--surface-hover','hsl('+hue+','+Math.max(10,sat-5)+'%,92.5%)');
      }
    }
  }
}catch(e){}})();`;

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'MindSpace',
      },
      {
        name: 'description',
        content: 'Your private, high-density knowledge space.',
      },
    ],
    links: [
      {
        rel: 'preconnect',
        href: 'https://fonts.googleapis.com',
      },
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Anton&family=Instrument+Serif:ital@0;1&family=Geist:wght@400;500;600&family=Geist+Mono:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600;700;800&display=swap',
      },
      {
        rel: 'stylesheet',
        href: appCss,
      },
    ],
  }),
  notFoundComponent: DefaultNotFound,
  shellComponent: RootDocument,
});

function DefaultNotFound() {
  return (
    <div className="bg-sky bg-drafting-grid flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <div className="reg-plate relative z-10 max-w-md px-10 py-10">
        <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
          ERR · 404
        </span>
        <h1 className="mt-2 font-serif text-5xl font-normal tracking-tight text-[var(--text-primary)]">
          Page <em className="italic text-[var(--primary)]">not found</em>.
        </h1>
        <p className="mt-3 text-sm text-[var(--text-secondary)]">
          The requested workspace or resource sheet does not exist.
        </p>
        <Link to="/" className="btn-editorial mt-6">
          Return to Home
        </Link>
      </div>
    </div>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link id="mindspace-favicon" rel="icon" type="image/svg+xml" href="/mindspace-logo.svg" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="min-h-screen bg-[var(--background)] text-[var(--text-primary)] font-sans antialiased selection:bg-[var(--primary)] selection:text-[var(--on-primary)]">
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
