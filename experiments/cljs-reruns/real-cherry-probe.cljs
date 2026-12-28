(ns real-cherry-probe
  (:require ["../../dist/interop/app.js" :as app]))

;; Re-run of the R2 probe (experiments/real-cherry-probe.cljs, y9d.3) at
;; the pinned cherry version — cherry persistent collections against the
;; REAL built tambor ops app (dist/interop/app.js) via the DataOps ops.
;; Path adjusted for experiments/cljs-reruns/. The ops app rides the core
;; dispatcher now (interop-model, single-dispatcher): makeOpsApp builds a
;; core App and the batch crosses the boundary once, through the ops.

;; clj->js keeps fn values (unlike #js, which drops them in cherry)
(def cljs-ops
  (clj->js {:get     (fn [c k] (get c k))
            :assoc   (fn [c k v] (assoc c k v))
            ;; REAL FINDING: vector deletion is not CLJS dissoc — the ops own it
            ;; (subvec splice keeps the prefix structurally shared)
            :dissoc  (fn [c k] (if (vector? c)
                                 (into (subvec c 0 k) (subvec c (inc k)))
                                 (dissoc c k)))
            :toArray (fn [x] (to-array x))
            :tag     (fn [x]
                       (if (keyword? x)
                         (if-let [n (namespace x)] (str n "/" (name x)) (name x))
                         x))}))

;; REAL FINDING (EVALUATION.md "Seam path materialization"), now fixed AT
;; THE SEAM: the seam tier materializes host paths once at the boundary
;; through ops.toArray, so cherry persistent-vector keyword paths are
;; first-class — no probe-side to-array anymore; the state stays
;; persistent and only the internal path representation converts.
(def batch [[:update [:todos 2 :complete?] not]
            [:set [:n] 42]
            [:delete [:todos 1]]])

(def state {:todos [{:description "first" :complete? false}
                    {:description "second" :complete? false}
                    {:description "third" :complete? false}]
            :n 1})

;; the options are #js around locals: #js wraps the values by reference —
;; the persistent state stays persistent and cljs-ops is already a JS
;; object. clj->js here would CONVERT the state to a plain object and
;; lose the identity the probe is checking.
(def ops-app (app/makeOpsApp #js {:state state :ops cljs-ops}))
(def r (ops-app/dispatch batch))

(js/console.log "result persistent map:" (map? r))
(js/console.log "n:" (:n r) "todo2 complete?:" (:complete? (get-in r [:todos 1])))
(js/console.log "todos after delete:" (pr-str (mapv :description (:todos r))))
(js/console.log "input untouched, todo2:" (:complete? (get-in state [:todos 2])))
(js/console.log "untouched todo shared:" (identical? (get-in state [:todos 0]) (get-in r [:todos 0])))

;; timing: 1000 dispatches on a 5000-item persistent state, through the
;; ops app's one commit stream. (The app is a top-level def: cherry's
;; ns-style interop call on a let-bound local escapes the let's scope.)
(def big {:todos (vec (for [i (range 5000)] {:description (str "t" i) :complete? false})) :n 1})
(def timing-app (app/makeOpsApp #js {:state big :ops cljs-ops}))
(let [t0 (js/performance.now)
      _ (dotimes [_ 1000] (timing-app/dispatch [[:update [:todos 7 :complete?] not]]))
      t1 (js/performance.now)]
  (js/console.log "1000 dispatches on 5000 items:" (.toFixed (- t1 t0) 2) "ms total,"
                  (.toFixed (/ (- t1 t0) 1000) 4) "ms/dispatch"))

(def ok (and (map? r)
             (= 42 (:n r))
             (true? (:complete? (get-in r [:todos 1])))
             (= ["first" "third"] (mapv :description (:todos r)))
             (false? (:complete? (get-in state [:todos 2])))
             (identical? (get-in state [:todos 0]) (get-in r [:todos 0]))))
(js/console.log "REAL-CHERRY-PROBE:" (if ok "PASS" "FAIL"))
(when-not ok (js/process.exit 1))
