// Eye paintings in the coordinates of the original sheets. A change of
// expression can replace a single eyelid without moving the face or hair.
const ink = '#26151e';

function fill(g, color, path) {
    g.fillStyle = color;
    const shape = new Path2D(path);
    g.fill(shape);
    if (color === ink) {
        // A second fine pass leaves a few loose marks at the lash tips.
        g.save();
        g.translate(-1.3, .7);
        g.strokeStyle = '#341b1caa';
        g.lineWidth = 1.25;
        g.setLineDash([6,1,11,3,3,2,15,4]);
        g.stroke(shape);
        g.restore();
    }
}

function line(g, path, color = '#3a2024', width = 1.65) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke(new Path2D(path));
}

// Use the lid as a stencil. The lower iris catches a brush of local colour
// and the lid casts a narrow lavender shadow over the white of the eye.
function eye(g, white, lash, iris, shade, reflection) {
    g.save();
    const shape = new Path2D(white);
    g.fillStyle = '#fffaf6';
    g.fill(shape);
    g.clip(shape);
    fill(g, ink, iris);
    g.save();
    g.clip(new Path2D(iris));
    g.globalAlpha = .8;
    fill(g, shade[0], shade[1]);
    // Leave the lit edge of the iris a little uneven like the hair.
    g.globalAlpha = .58;
    g.translate(0,-2);
    line(g, shade[1], shade[0], 3);
    g.translate(0,2);
    g.globalAlpha = 1;
    line(g, iris, '#2e1926b0', 2);
    fill(g, '#fffdf8', reflection);
    g.restore();
    g.translate(0, 6);
    fill(g, '#81588336', lash);
    g.restore();
    fill(g, ink, lash);
}

// Ruri looks up from under the upswept outer corner. Only her near
// eye shuts when she winks at the player.
export function drawRuriEyes(g, mood) {
    const sad = mood === 'upset';
    const honey = ['#9b4827', 'M223 410Q244 421 256 402L254 438H223Z M320 407Q341 425 365 395V435H318Z'];
    eye(g, 'M220 381Q242 355 266 395Q273 433 251 433Q232 436 220 381Z',
        'M212 374L222 378Q246 353 268 398Q238 368 227 392L227 400Z M223 378L218 366L231 376Z',
        'M226 385C229 361 255 371 253 407C253 449 226 436 226 385', honey,
        'M232 391Q231 377 238 380Q244 386 238 395Q234 398 232 391');
    if (mood === 'happy') {
        fill(g, ink, 'M311 408Q332 385 370 381L389 374L379 384L391 386Q350 388 326 408L367 412Q346 417 316 415Z');
        line(g, 'M324 401Q349 384 382 384M361 403L381 410');
    } else {
        eye(g, 'M311 395Q339 347 390 374Q390 425 346 428Q316 432 311 395Z',
            'M308 399Q328 349 376 367L393 357L389 370L398 366L386 392Q387 382 374 377Q336 363 308 399Z',
            'M320 391C321 352 364 358 362 399C361 438 315 442 320 391', honey,
            'M326 384Q327 372 335 375Q342 386 331 392Q326 392 326 384M351 408L355 411L350 414Z');
        line(g, 'M318 376Q342 353 362 361M365 424Q379 418 383 407');
    }
    if (sad) line(g, 'M248 434L257 435M337 431Q356 434 367 428', '#825056');
}
