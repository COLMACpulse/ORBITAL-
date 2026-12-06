# Changelog

v0.20 (studio layout)
+ New layout matching the studio mockup: wordmark and tagline header, left rail (Spin, Resand, Keep, Signature), source and finish side by side with arrows, six-thumbnail strip, sliders and mode segments, four-button action bar, Creative Signature panel with tile menus, settings drawer.
+ Direction lock: tap one of the six directions; SPIN and RESAND stay in it until untapped. Persists between visits.
+ ONE TOUCH on phone hides sliders but keeps the mode buttons.
+ Engine untouched (engine ID unchanged from v0.19). v9 and v10 formulas reproduce exactly.

CREW ERRORS ON RECORD
- First phone build overflowed sideways (grid column min width) and put the footer at the top. Caught in screenshots before shipping.
- ONE TOUCH initially hid the mode buttons on phone. Caught by the smoke test.

v0.19 (phase 2)
+ Recipe v10: speckle caps (44 .13, 35 .15, 40 .18, 47 .18, 37 .25, 30 .70, 33 .45, 32 .50), analog-weighted treatment pick, no forced media pick, media ceiling 0.6, strength boost 1.6 / 2.0.
+ Gate: speckle limit (.35 / .8 / 1.6) and contrast floor (.80 / .65 / .50) per mode; up to two extra candidate rounds per slot.
+ v9 formulas accepted under the v0.18 engine ID; v9 path unchanged and proven.
+ Cards show speckle and contrast kept.

CREW ERRORS ON RECORD
- First boost patch read the controls before they were defined. It only broke v10 (v9 short-circuited), so the v9 identity test passed while v10 crashed. Caught by the simulation, fixed before any render was shown.
- First proof pass exposed a fog failure (washed-out Warmth and Atmosphere) that my metrics did not catch. Added the contrast floor after seeing it, not before.

v0.18
+ Recipe v9, explicit direction gene, single kernel, worker fix (about 12x), phone bar, stage locks, new storage key, boneyard.
