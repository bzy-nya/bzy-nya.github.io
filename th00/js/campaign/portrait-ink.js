import { walkOutline } from './portrait-pen.js';

// Upper colour and ink layers for Ruri. All strokes
// use the coordinates of the uncut sheets. A stroke group gives the first
// and last pen stroke of a fold, each described by its two endpoints.
export function drawRuriInk(g) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // Keep the dry brush identical across expressions and play sessions.
    let seed = 169;
    const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;
    const jitter = width => (random() - .5) * width;

    function strokes(color, gap, weight, broken, groups) {
        g.strokeStyle = color;
        for (const [ax,ay,bx,by,cx,cy,dx,dy] of groups) {
            const count = Math.max(2, Math.round((Math.hypot(ax-cx,ay-cy) + Math.hypot(bx-dx,by-dy)) / (2 * gap)));
            for (let i = 0; i <= count; i++) {
                const f = (i + jitter(.55)) / count;
                const x = ax + f * (cx-ax) + jitter(3), y = ay + f * (cy-ay) + jitter(3);
                const u = bx + f * (dx-bx) - x + jitter(5), v = by + f * (dy-by) - y + jitter(5);
                const len = Math.hypot(u,v);
                const pressure = .55 + random() * .45;
                const n = Math.max(2, Math.floor(len / (broken ? 6 : 14)));
                let px = x, py = y;
                for (let k = 1; k <= n; k++) {
                    const t = k / n;
                    const qx = x + t*u + jitter(2), qy = y + t*v + jitter(2);
                    const grain = broken ? random() : 1;
                    if (grain > .21) {
                        g.lineWidth = weight * (.58 + .42*Math.sin(Math.PI * (k-.5)/n)) * (.68 + random()*.7);
                        g.globalAlpha = pressure * grain;
                        g.beginPath();
                        g.moveTo(px,py);
                        g.lineTo(qx,qy);
                        g.stroke();
                    }
                    px = qx;
                    py = qy;
                }
            }
        }
        g.globalAlpha = 1;
    }

    ruri({
        // A thin wash under the nib keeps light and shadow legible even
        // after downsampling the painting to half size in a dialogue.
        outline(path) {
            const line = new Path2D(path);
            g.strokeStyle = '#131127df';
            g.lineWidth = 2.25;
            g.stroke(line);
            g.save();
            g.translate(-1.6, 1.8);
            g.lineWidth = 1.18;
            g.setLineDash([12,3,7,5,21,3,5,1,7,23]);
            g.strokeStyle = '#100a1bb8';
            g.stroke(line);
            g.restore();
        },
        wash(color, path) { g.fillStyle = color; g.fill(new Path2D(path)); },
        pen(color, width, path) { g.strokeStyle = color; g.lineWidth = width; g.stroke(new Path2D(path)); },
        hatch(...groups) { strokes('#12102fd9', 5.8, 2.15, false, groups); },
        tint(color, ...groups) { strokes(color, 3.2, 3.15, true, groups); },
        light(...groups) { strokes('#f4f7ffc4', 3.1, 2.45, true, groups); }
    });
    contour(g, random);
    g.restore();
}

// Follow just the silhouette, including open gaps between locks of hair.
// Short retraced sections leave a second broken line beside the first.
// This pass runs once per portrait, before any facial expression is drawn.
function contour(g, random) {
    // Pixel coordinates already account for the right portrait's offset.
    g.resetTransform();
    const main = new Path2D(), echo = new Path2D();
    walkOutline(g, line => {
        let offset = 0;
        for (let i = 0; i < line.length; i += 2) {
            const j = (i+2) % line.length;
            const x = line[i], y = line[i+1];
            const dx = line[j]-x, dy = line[j+1]-y;
            const t = (random()-.5)*.49;
            if (i === 0) main.moveTo(x,y);
            main.lineTo(x-dy*t, y+dx*t);
            if (i % 22 === 0) {
                offset = random() < .72 ? random()*.45+.36 : -.42;
                echo.moveTo(x,y);
            } else if (i % 22 < 18) {
                echo.lineTo(x-dy*offset, y+dx*offset);
            }
        }
        main.closePath();
    });
    g.globalCompositeOperation = 'source-over';
    g.lineWidth = 2.28;
    g.strokeStyle = '#15111ed3';
    g.stroke(main);
    g.strokeStyle = '#130f21a0';
    g.lineWidth = 1.24;
    g.stroke(echo);
}


function ruri({wash, pen, hatch, tint, light, outline}) {
    // The bulb lights the left sleeve. The right side turns into the wings.
    wash('#14175959', 'M140 429L170 407L145 468L213 401L185 498L224 460L228 505L272 523L311 527L263 500L227 468L224 430L206 341L155 400Z M472 308Q487 399 443 475L474 440L408 526Q475 511 519 392L527 475L556 417Z');
    tint('#282277bc', [148,417,177,359,182,424,191,386], [175,489,204,431,226,506,229,478],
        [492,386,481,329,528,414,535,350], [387,523,422,477,440,515,465,470]);
    light([143,311,185,256,177,311,208,266], [223,309,247,264,285,320,312,268],
        [317,267,329,295,374,252,385,283], [121,377,159,316,134,384,146,349],
        [407,215,436,240,434,204,474,255], [411,456,429,430,489,424,476,395]);
    pen('#101027ce', 2, 'M83 300Q122 330 173 250M113 303L100 299M132 273Q157 206 268 200M205 167Q230 185 260 195M268 202Q215 159 275 111M195 331Q185 405 215 435L189 417M206 381Q214 420 224 423M414 383Q416 422 383 439M392 481Q447 452 448 409M492 430Q503 487 451 519M296 215Q324 159 393 161');
    wash('#f6a44267', 'M318 519L371 503L344 530L319 528Z M185 665L206 657L192 671Z M472 691L506 670L482 708Z M451 804L545 713L483 790Z');
    tint('#dc8a4497', [319,529,327,515,346,521,355,511], [48,542,63,512,73,532,83,515], [476,712,487,692,492,713,505,691]);
    tint('#8782cda8', [181,584,191,554,211,602,223,575], [213,647,232,616,245,646,250,634],
        [242,676,267,642,267,669,284,628], [434,691,464,651,458,670,484,641], [429,628,435,588,439,609,452,579]);
    light([200,571,216,539,249,560,270,533], [314,625,339,590,333,622,354,590], [384,592,390,619,402,601,415,617],
        [68,670,114,594,91,615,101,598], [429,545,474,516,495,546,518,513], [138,806,192,753,202,793,244,730]);
    // Follow the pinch below the ribbon, then open out into two deep pleats.
    wash('#10146d70', 'M264 685L299 638L280 728L305 710L271 754Z M314 682L354 700L346 714L302 695Z M393 646L430 630L422 703L371 746L409 697Z M256 763L319 753L300 785L277 796Z M317 822L270 910L240 1120L212 1147L183 1080L138 1105L290 890Z M427 966L481 1091L449 1144L391 1098Z');
    hatch([263,690,290,661,280,739,301,701], [305,687,311,683,343,708,352,695],
        [346,785,370,771,371,789,410,752], [277,781,322,753,313,782,342,766],
        [258,824,285,805,231,888,319,807], [131,1104,272,902,172,1081,256,957],
        [170,1078,256,946,211,1147,246,1055], [394,1106,433,961,446,1152,481,1086]);
    tint('#8791f6b0', [308,1082,358,944,327,1090,400,892], [44,1075,187,902,101,1056,172,979],
        [449,886,541,1043,484,902,544,1004], [291,750,317,715,314,745,350,717]);
    light([309,1061,355,962,334,1076,393,918], [63,1073,166,954,98,1060,197,942],
        [448,915,488,1004,469,916,531,1039], [374,747,388,727,399,735,414,708]);
    pen('#0b0f2db3', 2.2, 'M287 653Q270 700 278 749L249 773L263 779L260 802Q194 825 136 929M327 799L239 901L261 867M364 575L303 619L322 649L364 597L348 703L312 688M378 597L411 648L428 630M434 840Q479 880 509 938M474 1042L429 931L442 1003');
    outline('M139 345Q163 260 219 236M151 331Q156 376 144 391L119 404M211 294Q170 391 205 423Q185 406 175 394M220 310Q210 338 216 361M230 339Q252 358 261 381M256 311Q258 363 303 401Q274 378 276 328M297 263Q279 337 312 373Q303 346 316 311M317 293L327 329M343 262Q359 336 406 391M340 231Q377 245 391 271M402 325Q422 361 490 370M386 438Q427 410 409 352M408 449Q456 406 438 368M417 495Q472 453 452 408L475 458M471 316Q523 398 550 388M438 235L449 261L471 275L448 287L445 315L425 297L397 300L405 277L391 253L418 257Z');
    outline('M149 491Q178 498 238 523M206 560Q236 516 276 524Q306 544 308 588M168 567L192 567L211 580M174 604Q211 610 201 631M231 621Q212 627 205 649M208 663Q229 695 256 676L272 682M288 592L286 639Q271 679 241 679M314 520L366 573L371 540M376 532L401 579L413 608M409 558L438 553Q463 557 477 592M453 676L468 642M427 689L453 690L470 671L489 666M473 704L506 689M366 592L354 602M376 602L406 648L428 620Q402 580 368 579M293 617Q321 584 359 581M390 631L414 693L377 705L372 612');
    outline('M72 505Q92 526 94 498M84 481L100 506Q112 500 104 480L92 467M107 501Q115 489 110 477L100 456M119 500Q127 489 117 469M90 515Q90 550 111 564M129 507Q149 543 125 564M86 581L95 565L139 563L145 580Z M95 582C8 620 27 679 78 708L87 724L141 728L146 714Q209 673 174 611L147 580L91 582M146 714L78 708M424 559Q493 487 587 485M415 734L444 775L468 791M124 816Q155 732 261 689M141 818Q210 793 266 747');
    pen('#10122be6', 2, 'M454 796L462 806L504 751M398 810Q428 791 436 809M406 835Q417 817 434 827M285 808Q199 818 137 931M392 816Q357 885 350 921');
    tint('#3942a8b5', [147,1140,176,1092,171,1118,181,1105], [211,1170,224,1146,240,1145,272,1112], [406,1168,426,1128,453,1174,468,1132]);
    pen('#241522c7', 1.65, 'M311 515Q246 493 232 470M398 469L371 496L371 545M317 522L299 534M97 452Q76 455 57 483M76 519L52 618M411 835L425 823L442 825M439 851L460 849L533 784M497 670L530 680L562 710M436 850Q482 869 506 927');
}
