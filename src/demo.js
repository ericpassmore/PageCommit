export const demoFiles=new Map([
['index.html',`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Northline Studio</title>
  <link rel="stylesheet" href="styles/site.css">
</head>
<body>
  <header class="site-header">
    <a class="wordmark" href="index.html">northline<span>.</span></a>
    <nav><a href="index.html">Home</a><a href="about.html">About</a><a href="#contact">Contact</a></nav>
  </header>
  <main>
    <section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">DESIGN &amp; DIGITAL STUDIO</p>
        <h1>Good work starts with a little curiosity.</h1>
        <p class="lead">We design thoughtful, lasting digital experiences for people and organizations with something worth saying.</p>
        <a class="cta" href="about.html">Explore our work <span>↗</span></a>
      </div>
      <div class="hero-art"><div class="arch"></div><div class="sun"></div><div class="tile"></div><p>01 / SPACE &amp; FORM</p></div>
    </section>
    <section class="work">
      <p class="eyebrow">OUR APPROACH</p>
      <h2>Simple ideas, carefully made.</h2>
      <div class="cards">
        <article><h3>Strategy</h3><p>Start with the right questions, then turn ideas into direction.</p></article>
        <article><h3>Design</h3><p>Make every interaction feel intentional and human.</p></article>
        <article><h3>Development</h3><p>Build experiences that are fast, accessible, and built to last.</p></article>
      </div>
    </section>
  </main>
  <footer id="contact">Northline Studio · hello@example.com</footer>
</body>
</html>
`],
['about.html',`<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>About | Northline</title><link rel="stylesheet" href="styles/site.css"></head>
<body>
  <header class="site-header"><a class="wordmark" href="index.html">northline<span>.</span></a><nav><a href="index.html">Home</a><a href="about.html">About</a></nav></header>
  <main class="work"><p class="eyebrow">ABOUT US</p><h1>Small team. Big ideas.</h1><p class="lead">Our work brings clarity, character and purpose to the web.</p></main>
  <footer>Northline Studio</footer>
</body>
</html>
`],
['styles/site.css',`*{box-sizing:border-box}
body{margin:0;background:#f9f6ef;color:#233734;font:16px/1.55 system-ui,sans-serif}
.site-header{padding:24px 6%;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #deded3}
.wordmark{font-weight:850;font-size:26px;letter-spacing:-1.6px;color:#203c37;text-decoration:none}
.wordmark span{color:#d56d43}nav{display:flex;gap:22px}nav a{color:#344c47;text-decoration:none;font-size:14px;font-weight:600}
.hero{display:grid;grid-template-columns:1.12fr 0.88fr;min-height:400px;gap:28px;align-items:center;padding:48px 6%}
.eyebrow{letter-spacing:2px;font-size:10px;font-weight:800;color:#ab573e;margin:0 0 16px}
h1{font:500 clamp(34px,5.4vw,64px)/1.05 Georgia,serif;letter-spacing:-1.7px;margin:0 0 22px}
.lead{max-width:480px;color:#50625e;font-size:15px;margin-bottom:26px}
.cta{display:inline-block;background:#263e39;border-radius:3px;padding:12px 16px;color:#fff;text-decoration:none;font-size:13px;font-weight:650}
.cta span{margin-left:12px}.hero-art{position:relative;overflow:hidden;background:#d9a276;min-height:320px;border-radius:3px}
.hero-art .arch{position:absolute;width:65%;height:87%;left:-5%;bottom:-10%;border-radius:48% 48% 0 0;background:#486559;transform:rotate(-9deg)}
.hero-art .sun{position:absolute;width:29%;aspect-ratio:1;top:12%;right:11%;border-radius:50%;background:#f7dfae}
.hero-art .tile{position:absolute;width:47%;height:62%;right:1%;bottom:-5%;background:#a74f3d;transform:rotate(16deg);border-radius:48% 48% 0 0}
.hero-art p{position:absolute;bottom:2%;left:6%;font-size:9px;letter-spacing:1px;color:white}
.work{padding:38px 6% 58px;background:#f0eee3}h2{font:500 32px Georgia,serif;margin:0 0 24px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}.cards article{border-top:1px solid #c5cabf;padding:18px 0}
.cards h3{margin:0 0 8px;font-size:17px}.cards p{font-size:13px;color:#53635a;margin:0}
footer{padding:22px 6%;font-size:12px;color:#52635a}
@media(max-width:570px){.hero{grid-template-columns:1fr;padding:30px 6%}.hero-art{min-height:240px}.cards{grid-template-columns:1fr}.site-header{padding:16px 6%}nav{gap:10px}nav a{font-size:12px}}
`]
]);
