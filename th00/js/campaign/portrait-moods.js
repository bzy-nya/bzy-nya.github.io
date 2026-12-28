import { makePen } from './portrait-pen.js';

// The HUD anchors each face at (x, y). The dialogue gestures are drawn
// in the same 887 × 1774 space. Open eyes, including the one seen through
// Souma's monocle, always belong to the base painting.
export const faces = {
    ruriko: {
        x: 439, y: 501, cheek: [456, 542],
        happy: {
            // Wink beneath the raised eyebrow. Keep the two locks at the temple.
            skin: 'M469 459Q488 414 539 413L568 414L588 421L610 409L605 437L604 473L594 499L553 532L509 536Z',
            ink: 'M484 481Q516 438 568 442L582 434L576 445L589 445Q530 448 493 482L550 477Q523 485 485 488Z',
            line: 'M486 479Q508 458 540 446M497 488L517 486M576 443L587 437M594 403L605 432L610 437M601 428L606 457'
        },
        upset: {
            skin: 'M454 583L526 559L534 601L522 639L487 636L453 603Z',
            ink: 'M469 613L473 606Q488 589 503 590L516 594Q489 589 469 613',
            line: 'M473 608Q493 582 513 594M520 532L538 528M367 579L379 578'
        }
    },
    souma: {
        x: 391, y: 466, cheek: [413, 542],
        happy: {
            skin: 'M379 569L410 569L409 586L380 587Z',
            ink: 'M372 569Q390 587 417 568Q398 594 372 569',
            line: 'M376 574Q391 586 410 574'
        },
        upset: {
            skin: 'M379 569L410 569L409 586L380 587Z',
            lip: 'M372 589Q376 564 397 568Q408 568 411 587L393 586Z',
            line: 'M373 584Q378 565 397 569M298 516L316 519M451 518L466 519'
        }
    },
    akane: {
        x: 407, y: 497, cheek: [415, 552],
        happy: {
            skin: 'M412 578L460 566L464 587L413 596Z',
            lip: 'M409 583Q439 585 462 567Q462 600 449 611Q436 619 409 583',
            ink: 'M409 583L425 584L420 593Z',
            line: 'M417 584Q444 581 460 570M446 613L451 609'
        },
        upset: {
            skin: 'M412 578L460 566L464 587L413 596Z',
            ink: 'M422 595Q434 575 456 584Q435 581 422 595',
            line: 'M421 596L429 587L440 583M344 558L354 560M461 529L484 526'
        }
    },
    yura: {
        x: 376, y: 532, cheek: [357, 598],
        happy: {
            skin: 'M362 619L393 619L392 635L361 634Z',
            ink: 'M357 623Q379 641 410 609Q388 646 357 623',
            line: 'M363 628Q381 634 394 625'
        },
        upset: {
            skin: 'M362 619L393 619L392 635L361 634Z',
            lip: 'M355 641Q361 616 380 617L402 622L395 642Q381 636 355 641',
            ink: 'M393 621L402 622L400 632Z',
            line: 'M355 642L361 627L373 618M401 622L397 639M436 566L456 564'
        }
    },
    sorane: {
        x: 291, y: 533, cheek: [299, 550],
        happy: {
            // A quiet laugh as the sphere starts to turn again.
            skin: 'M201 502Q226 461 261 492L279 506L280 551L253 570L227 574L218 540L209 538Z M316 473Q337 420 393 430L440 442L460 468L440 520L404 533L347 540Z',
            ink: 'M218 541Q224 486 264 518Q232 501 223 543Z M335 508Q388 436 434 490L425 489Q386 458 338 515Z',
            line: 'M222 532Q230 501 253 512M337 505Q382 447 428 483M413 480L430 492M213 538L220 535'
        },
        upset: {
            skin: 'M286 587L350 571L348 605L337 639L312 632Z',
            ink: 'M296 614Q314 585 344 599L328 597Q309 598 296 614Z',
            line: 'M302 607Q318 589 341 598M237 572L248 570M336 542L361 538'
        }
    }
};

export function expression(g, normal, face, mood) {
    const { skin, lip, ink, line } = face[mood];
    const sample = document.createElement('canvas');
    sample.width = sample.height = 14;
    sample.getContext('2d').drawImage(normal, ...face.cheek, 14, 14, 0, 0, 14, 14);
    g.fillStyle = g.createPattern(sample, 'repeat');
    g.fill(new Path2D(skin));
    const pen = makePen(g, face.x);
    if (lip) {
        const path = new Path2D(lip);
        g.fillStyle = '#f69984';
        g.fill(path);
        pen.ink(lip, 3.4, '#321724');
    }
    if (ink) {
        g.fillStyle = '#25151b';
        g.fill(new Path2D(ink));
    }
    pen.ink(line, 2.6, '#2b121e');
}
