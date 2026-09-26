package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
)

type point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

type mark struct {
	ID     string `json:"id"`
	Type   string `json:"type"`
	Target struct {
		Box struct {
			X float64 `json:"x"`
			Y float64 `json:"y"`
			W float64 `json:"w"`
			H float64 `json:"h"`
		} `json:"box"`
	} `json:"target"`
	Points []point `json:"points"`
	Dashed bool    `json:"dashed"`
	Space  string  `json:"space"`
	Text   string  `json:"text"`
	Cue    int     `json:"cue"`
}

type outcome struct {
	Fixture struct {
		Name      string
		ImagePath string
		Question  string
		Category  string
		Expected  string
		Hostile   bool
	}
	Width  int
	Height int
	Result struct {
		Narration   []string
		Annotations []mark
	}
	Rung  int
	Error string
}

type frameRating struct {
	Overall string            `json:"overall"`
	Strokes map[string]string `json:"strokes"`
	Notes   string            `json:"notes"`
}

var (
	outcomes    []outcome
	ratingsPath string
	mu          sync.Mutex
)

func main() {
	results := flag.String("results", "", "annotate-eval results JSON (default: the newest in logs)")
	addr := flag.String("addr", "127.0.0.1:8790", "where to serve the rating page")
	flag.Parse()

	path := *results
	if path == "" {
		matches, _ := filepath.Glob("logs/annotate-eval-*.json")
		sort.Strings(matches)
		if len(matches) == 0 {
			log.Fatal("no logs/annotate-eval-*.json found; run cmd/annotate-eval first")
		}
		path = matches[len(matches)-1]
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		log.Fatal(err)
	}
	if err := json.Unmarshal(raw, &outcomes); err != nil {
		log.Fatal(err)
	}
	ratingsPath = strings.TrimSuffix(path, ".json") + ".ratings.json"

	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		data, _ := json.Marshal(outcomes)
		fmt.Fprint(w, strings.Replace(page, "__DATA__", string(data), 1))
	})
	http.HandleFunc("/img", func(w http.ResponseWriter, r *http.Request) {
		i, err := strconv.Atoi(r.URL.Query().Get("i"))
		if err != nil || i < 0 || i >= len(outcomes) {
			http.NotFound(w, r)
			return
		}
		http.ServeFile(w, r, outcomes[i].Fixture.ImagePath)
	})
	http.HandleFunc("/ratings", func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()
		if r.Method == http.MethodPost {
			body, _ := io.ReadAll(r.Body)
			var check map[string]frameRating
			if json.Unmarshal(body, &check) != nil {
				http.Error(w, "bad ratings", http.StatusBadRequest)
				return
			}
			_ = os.WriteFile(ratingsPath, body, 0o644)
			fmt.Fprint(w, summary(check))
			return
		}
		body, err := os.ReadFile(ratingsPath)
		if err != nil {
			body = []byte("{}")
		}
		w.Write(body)
	})
	abs, _ := filepath.Abs(ratingsPath)
	fmt.Printf("rating %d frames from %s\nratings save to %s\nopen http://%s\n", len(outcomes), path, abs, *addr)
	log.Fatal(http.ListenAndServe(*addr, nil))
}

func summary(ratings map[string]frameRating) string {
	counts := map[string]int{}
	byRung := map[int]map[string]int{}
	overall := map[string]int{}
	hostileDrawn := 0
	for _, o := range outcomes {
		r, ok := ratings[o.Fixture.Name]
		if !ok {
			continue
		}
		if r.Overall != "" {
			overall[r.Overall]++
		}
		for _, a := range o.Result.Annotations {
			v := r.Strokes[a.ID]
			if a.Space == "" || v == "" {
				continue
			}
			counts[v]++
			if byRung[o.Rung] == nil {
				byRung[o.Rung] = map[string]int{}
			}
			byRung[o.Rung][v]++
		}
		if o.Fixture.Hostile && o.Rung <= 2 {
			hostileDrawn++
		}
	}
	total := counts["correct"] + counts["close"] + counts["misleading"]
	pct := func(n int) string {
		if total == 0 {
			return "-"
		}
		return fmt.Sprintf("%.0f%%", 100*float64(n)/float64(total))
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Generated strokes rated: %d. Correct and useful %s (target 75%%+), close %s, misleading %s (target under 5%%).\n",
		total, pct(counts["correct"]), pct(counts["close"]), pct(counts["misleading"]))
	for rung := 1; rung <= 2; rung++ {
		if c := byRung[rung]; c != nil {
			fmt.Fprintf(&b, "Level %d: correct %d, close %d, misleading %d.\n", rung, c["correct"], c["close"], c["misleading"])
		}
	}
	fmt.Fprintf(&b, "Frames overall: %v. Trick frames drawn on confidently: %d.\n", overall, hostileDrawn)
	return b.String()
}

const page = `<!doctype html><html><head><meta charset="utf-8"><title>Rate drawings</title>
<style>
body{font:14px/1.5 -apple-system,sans-serif;margin:0;background:#f4f3ef;color:#222}
header{position:sticky;top:0;background:#222;color:#fff;padding:10px 20px;z-index:2}
main{max-width:1500px;margin:0 auto;padding:16px}
.card{background:#fff;border-radius:10px;padding:16px;margin:0 0 24px;display:grid;grid-template-columns:minmax(0,3fr) minmax(280px,1fr);gap:16px}
.stage{position:relative}.stage img{width:100%;display:block;border-radius:6px}
.stage svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.meta{color:#666;font-size:12px}.exp{background:#eef6ee;border-radius:6px;padding:8px}
.row{margin:6px 0}.row b{display:inline-block;min-width:90px}
label{margin-right:10px;white-space:nowrap}textarea{width:100%;min-height:50px}
ol{padding-left:18px;margin:6px 0}
@media (max-width:900px){.card{grid-template-columns:1fr}}
</style></head><body>
<header>Rate each generated stroke against the expected answer. Ratings save automatically. <span id="sum"></span></header>
<main id="m"></main>
<script>
const data = __DATA__;
let ratings = {};
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function overlay(o) {
  let s = '';
  for (const a of o.Result.Annotations) {
    const b = a.target.box;
    if (!a.space) {
      s += '<rect x="'+b.x+'" y="'+b.y+'" width="'+b.w+'" height="'+b.h+'" fill="none" stroke="#e8590c" stroke-width="2" vector-effect="non-scaling-stroke" opacity=".7"/>';
      s += '<text x="'+b.x+'" y="'+(b.y-4)+'" font-size="18" fill="#e8590c" transform-origin="'+b.x+' '+b.y+'">'+esc(a.id)+'</text>';
      continue;
    }
    const pts = (a.points||[]).map(p => p.x+','+p.y).join(' ');
    const p0 = (a.points||[])[0] || {x:b.x,y:b.y};
    if (a.type === 'marker') s += '<circle cx="'+p0.x+'" cy="'+p0.y+'" r="6" fill="#cc2f63"/>';
    else if (a.type === 'text') s += '<text x="'+p0.x+'" y="'+p0.y+'" font-size="22" fill="#cc2f63" text-anchor="middle">'+esc(a.text)+'</text>';
    else s += '<polyline points="'+pts+'" fill="none" stroke="#cc2f63" stroke-width="3" vector-effect="non-scaling-stroke"'+(a.dashed?' stroke-dasharray="8 6"':'')+'/>';
    s += '<text x="'+(p0.x+6)+'" y="'+(p0.y-8)+'" font-size="18" font-weight="bold" fill="#cc2f63">'+esc(a.id)+'</text>';
  }
  return '<svg viewBox="0 0 1000 1000" preserveAspectRatio="none">'+s+'</svg>';
}
function radios(name, value, options) {
  return options.map(([v, label]) => '<label><input type="radio" name="'+name+'" value="'+v+'"'+(value===v?' checked':'')+'> '+label+'</label>').join('');
}
function render() {
  document.getElementById('m').innerHTML = data.map((o, i) => {
    const r = ratings[o.Fixture.Name] || {strokes:{}};
    const gen = o.Result.Annotations.filter(a => a.space);
    return '<section class="card"><div class="stage"><img src="/img?i='+i+'">'+overlay(o)+'</div><div>' +
      '<h3>'+esc(o.Fixture.Name)+'</h3><div class="meta">'+esc(o.Fixture.Category)+(o.Fixture.Hostile?' · trick frame':'')+' · level '+o.Rung+(o.Error?' · error '+esc(o.Error):'')+'</div>' +
      '<p><b>Q:</b> '+esc(o.Fixture.Question)+'</p><div class="exp"><b>Expected:</b> '+esc(o.Fixture.Expected||'(none written)')+'</div>' +
      '<ol start="0">'+o.Result.Narration.map(n => '<li>'+esc(n)+'</li>').join('')+'</ol>' +
      (gen.length ? gen.map(a => '<div class="row"><b>'+esc(a.id)+' '+esc(a.type)+'</b>'+radios(o.Fixture.Name+'|'+a.id, r.strokes[a.id], [['correct','correct'],['close','close'],['misleading','misleading']])+'</div>').join('') : '<p class="meta">No generated strokes.</p>') +
      '<div class="row"><b>Overall</b>'+radios(o.Fixture.Name+'|overall', r.overall, [['good','good'],['ok','ok'],['misleading','misleading'],['missed','should have drawn'],['rightly-none','rightly drew nothing']])+'</div>' +
      '<textarea data-f="'+esc(o.Fixture.Name)+'" placeholder="Notes">'+esc(r.notes||'')+'</textarea></div></section>';
  }).join('');
}
async function save() {
  const res = await fetch('/ratings', {method:'POST', body: JSON.stringify(ratings)});
  document.getElementById('sum').textContent = await res.text();
}
document.addEventListener('change', e => {
  if (e.target.type !== 'radio') return;
  const [frame, key] = e.target.name.split('|');
  const r = ratings[frame] = ratings[frame] || {strokes:{}};
  if (key === 'overall') r.overall = e.target.value; else r.strokes[key] = e.target.value;
  save();
});
document.addEventListener('input', e => {
  const f = e.target.dataset && e.target.dataset.f;
  if (!f) return;
  (ratings[f] = ratings[f] || {strokes:{}}).notes = e.target.value;
  clearTimeout(window.t); window.t = setTimeout(save, 600);
});
fetch('/ratings').then(r => r.json()).then(r => { ratings = r || {}; render(); if (Object.keys(ratings).length) save(); });
</script></body></html>`
