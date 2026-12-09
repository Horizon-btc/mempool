import { ChangeDetectionStrategy, Component, Input, NgZone, OnInit, HostBinding, HostListener } from '@angular/core';
import { UntypedFormBuilder, UntypedFormGroup } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { EChartsOption, PieSeriesOption, echarts } from '@app/graphs/echarts';
import { merge, Observable } from 'rxjs';
import { map, shareReplay, startWith, switchMap, tap } from 'rxjs/operators';
import { SeoService } from '@app/services/seo.service';
import { StorageService } from '@app//services/storage.service';
import { MiningService, MiningStats } from '@app/services/mining.service';
import { StateService } from '@app/services/state.service';
import { originalChartColors as chartColors, poolsColor } from '@app/app.constants';
import { RelativeUrlPipe } from '@app/shared/pipes/relative-url/relative-url.pipe';
import { download } from '@app/shared/graphs.utils';
import { isMobile } from '@app/shared/common.utils';

interface PoolBlockPart {
  name: string;
  blockCount: number;
  kind: 'pool' | 'miner' | 'other';
}

/** One arc band of a pool's slice: the blocks one DATUM miner built templates for */
interface MinerBand {
  name: string;
  blockCount: number;
  poolName: string;
  poolShare: string;
  color: string;
  /** Where the band sits around the pie, as a share of a full turn from twelve o'clock */
  startAngle: number;
  endAngle: number;
  /**
   * Where the band sits across the wedge, as the share of the wedge's area lying inside each
   * edge: 0 at the hole and 1 at the rim
   */
  innerShare: number;
  outerShare: number;
  value: number;
  /** The pool's slug, which is what the chart's click handler navigates by */
  data: string;
}

@Component({
  selector: 'app-pool-ranking',
  templateUrl: './pool-ranking.component.html',
  styleUrls: ['./pool-ranking.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PoolRankingComponent implements OnInit {
  @Input() height: number = 300;
  @Input() widget = false;

  /**
   * The pools-and-miners page: the same stats as the ranking, drawn as two rings instead of one,
   * with no ranking table. Set from the route, so the dashboard widget stays the single ring.
   */
  nested = false;
  /** Where the timespan radios stay, which is this page rather than always the ranking */
  chartPath = '/graphs/mining/pools';

  miningWindowPreference: string;
  radioGroupForm: UntypedFormGroup;

  auditAvailable = false;
  indexingAvailable = false;
  isLoading = true;
  chartOptions: EChartsOption = {};
  chartInitOptions = {
    renderer: 'svg',
  };
  timespan = '';
  chartInstance: any = undefined;
  /** Measures pool names so a label is only drawn when it fits inside its own slice */
  private measureCtx: CanvasRenderingContext2D;

  /** The palette ECharts assigns pool slices from; yellow is reserved for the 'unknown' pool */
  private static readonly SERIES_COLORS = chartColors.filter(color => color !== '#FDD835');
  /**
   * Lightness the first band is drawn at and the floor the last one darkens to. The floor is
   * what keeps the deepest palette colours (navy, indigo, purple) off the page background: at
   * their own lightness those bands are all but invisible on it.
   */
  private static readonly BAND_LIGHTEST = 0.84;
  private static readonly BAND_DARKEST = 0.58;
  /** DATUM miners on AlphaPool that are run by the pool itself */
  private static readonly ALPHAPOOL_OWN_MINERS = ['BlockBuster3000', 'Sweaty Beaver', 'Grumpy Pickle', 'Tofu Toes', 'MineWithMe', 'Soggy Waffle']
    .map(name => PoolRankingComponent.normalizeName(name));

  @HostBinding('attr.dir') dir = 'ltr';

  miningStatsObservable$: Observable<MiningStats>;

  constructor(
    public stateService: StateService,
    private storageService: StorageService,
    private formBuilder: UntypedFormBuilder,
    private miningService: MiningService,
    private seoService: SeoService,
    private router: Router,
    private zone: NgZone,
    private route: ActivatedRoute,
  ) {
    this.nested = this.route.snapshot.data?.['nested'] === true;
    if (this.nested) {
      this.chartPath = '/graphs/mining/pools-miners';
    }
  }

  ngOnInit(): void {
    if (this.widget) {
      this.miningWindowPreference = '1w';
    } else if (this.nested) {
      this.seoService.setTitle($localize`:@@mining.pools-miners:Pools & Miners`);
      this.seoService.setDescription($localize`:@@meta.description.bitcoin.graphs.pools-miners:See how Bitcoin blocks split between mining pools and the individual miners building their templates.`);
      this.miningWindowPreference = this.miningService.getDefaultTimespan('24h');
    } else {
      this.seoService.setTitle($localize`:@@fe5317c6c60dd7e0e86f04d22f566f67cf04d404:Mining Pools`);
      this.seoService.setDescription($localize`:@@meta.description.bitcoin.graphs.pool-ranking:See the top Bitcoin mining pools ranked by number of blocks mined, over your desired timeframe.`);
      this.miningWindowPreference = this.miningService.getDefaultTimespan('24h');
    }
    this.radioGroupForm = this.formBuilder.group({ dateSpan: this.miningWindowPreference });
    this.radioGroupForm.controls.dateSpan.setValue(this.miningWindowPreference);

    this.indexingAvailable = (this.stateService.env.BASE_MODULE === 'mempool' &&
      this.stateService.env.MINING_DASHBOARD === true);
    this.auditAvailable = this.indexingAvailable && this.stateService.env.AUDIT;

    this.route
      .fragment
      .subscribe((fragment) => {
        if (['24h', '3d', '1w', '1m', '3m', '6m', '1y', '2y', '3y', 'all'].indexOf(fragment) > -1) {
          this.radioGroupForm.controls.dateSpan.setValue(fragment, { emitEvent: false });
        }
      });

    this.miningStatsObservable$ = merge(
      this.radioGroupForm.get('dateSpan').valueChanges
        .pipe(
          startWith(this.radioGroupForm.controls.dateSpan.value), // (trigger when the page loads)
          tap((value) => {
            this.isLoading = true;
            this.timespan = value;
            if (!this.widget) {
              this.storageService.setValue('miningWindowPreference', value);
            }
            this.miningWindowPreference = value;
          }),
          switchMap(() => {
            return this.miningService.getMiningStats(this.miningWindowPreference);
          })
        ),
        this.stateService.chainTip$
          .pipe(
            switchMap(() => {
              return this.miningService.getMiningStats(this.miningWindowPreference);
            })
          )
      )
      .pipe(
        map(data => {
          data['minersLuck'] = (100 * (data.blockCount / 1008)).toFixed(2); // luck 1w
          return data;
        }),
        tap(data => {
          this.isLoading = false;
          this.prepareChartOptions(data);
        }),
        shareReplay(1)
      );
  }

  generateChartSeriesData(miningStats): { pools: object[], bands: MinerBand[] } {
    let poolShareThreshold = 0;
    if (isMobile()) {
      poolShareThreshold = 0;
    } else if (this.widget) {
      poolShareThreshold = 0;
    }

    const data: object[] = [];
    // the pool behind each slice, in serie order, so the miner bands can be laid over the
    // slices once the whole pie is known and its angles can be worked out
    const sources: ({ pool, color: string } | null)[] = [];
    // ECharts hands out palette colours in serie order, skipping the slices that name their
    // own. Assigning them here instead keeps that same order while letting a pool's miner
    // bands be shaded from the colour its slice ends up with.
    let paletteIndex = 0;
    let totalShareOther = 0;
    let totalBlockOther = 0;
    let totalEstimatedHashrateOther = 0;

    let edgeDistance: any = '20%';
    if (isMobile() && this.widget) {
      edgeDistance = 0;
    } else if (isMobile() && !this.widget || this.widget) {
      edgeDistance = 10;
    }

    miningStats.pools.forEach((pool) => {
      if (parseFloat(pool.share) < poolShareThreshold) {
        totalShareOther += parseFloat(pool.share);
        totalBlockOther += pool.blockCount;
        totalEstimatedHashrateOther += pool.lastEstimatedHashrate;
        return;
      }
      const poolColor = poolsColor[pool.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()]
        ?? PoolRankingComponent.SERIES_COLORS[paletteIndex++ % PoolRankingComponent.SERIES_COLORS.length];
      sources.push({ pool, color: poolColor });
      data.push({
        itemStyle: {
          color: poolColor,
        },
        value: pool.share,
        name: pool.name + ((isMobile() || this.widget) ? `` : ` (${pool.share}%)`),
        label: {
          overflow: 'none',
          color: 'var(--grey)',
          alignTo: 'edge',
          edgeDistance: edgeDistance,
        },
        tooltip: {
          show: !isMobile() || !this.widget,
          backgroundColor: 'rgba(17, 19, 31, 1)',
          borderRadius: 4,
          shadowColor: 'rgba(0, 0, 0, 0.5)',
          textStyle: {
            color: 'var(--tooltip-grey)',
          },
          borderColor: '#000',
          formatter: () => this.poolTooltip(pool, miningStats)
        },
        data: pool.slug,
      } as PieSeriesOption);
    });

    const percentage = totalShareOther.toFixed(2) + '%';

    // 'Other' aggregates pools below the threshold, none of which is broken down by miner
    sources.push(null);
    data.push({
      itemStyle: {
        color: '#6b6b6b',
      },
      value: totalShareOther,
      name:  $localize`Other (${percentage})`,
      label: {
        overflow: 'none',
        color: 'var(--grey)',
        alignTo: 'edge',
        edgeDistance: edgeDistance
      },
      tooltip: {
        backgroundColor: 'rgba(17, 19, 31, 1)',
        borderRadius: 4,
        shadowColor: 'rgba(0, 0, 0, 0.5)',
        textStyle: {
          color: 'var(--tooltip-grey)',
        },
        borderColor: '#000',
        formatter: () => {
          const i = totalBlockOther.toString();
          if (['24h', '3d', '1w'].includes(this.miningWindowPreference)) {
            return `<b style="color: white">` + $localize`Other (${percentage})` + `</b><br>` + totalEstimatedHashrateOther.toFixed(2) + ' ' + miningStats.miningUnits.hashrateUnit + `<br>` + $localize`${ i }:INTERPOLATION: blocks`;
          } else {
            return `<b style="color: white">` + $localize`Other (${percentage})` + `</b><br>` + $localize`${ i }:INTERPOLATION: blocks`;
          }
        }
      },
      data: 9999 as any,
    } as PieSeriesOption);

    return { pools: data, bands: this.generateMinerBands(data, sources) };
  }

  /**
   * Lay the miner bands over the slices of a finished pie.
   *
   * A slice's angles are not known until the whole serie is, since ECharts scales them by the
   * serie's own total rather than by an assumed 100%, so this runs as a second pass and
   * measures each slice the way the pie itself does: from twelve o'clock, clockwise, each slice
   * taking its value's share of that total.
   */
  private generateMinerBands(pies: object[], sources: ({ pool, color: string } | null)[]): MinerBand[] {
    const total = pies.reduce((sum, pie) => sum + (parseFloat(pie['value']) || 0), 0);
    if (!total) {
      return [];
    }

    const bands: MinerBand[] = [];
    let cumulative = 0;

    pies.forEach((pie, i) => {
      const startAngle = cumulative / total;
      cumulative += parseFloat(pie['value']) || 0;
      const endAngle = cumulative / total;

      const source = sources[i];
      if (source) {
        bands.push(...this.generateSliceBands(source.pool, source.color, startAngle, endAngle));
      }
    });

    return bands;
  }

  /**
   * Divide one pool's slice into arc bands, one per miner that built its templates through
   * their own DATUM gateway.
   *
   * The slice keeps its angles — the pie is the pie it always was — and it is the depth of the
   * wedge that is shared out, so a pool only two degrees wide still has the full ring to show
   * its miners in. The bands, the pool's own blocks among them, climb outwards by size, putting
   * the biggest on the rim, which is also where the ring is roomiest.
   *
   * Each band's area is exactly its share of the pool's blocks, so a miner with half the pool's
   * blocks covers half the wedge. That is not half its depth: the wedge widens towards the rim,
   * so an outer band needs less depth than an inner one for the same area. The tooltip carries
   * the exact block counts.
   */
  /**
   * Split a pool's blocks into the pool's own templates, each named DATUM miner, and whatever
   * named miners the response left out. The parts add up to the pool's block count, which is
   * what lets an outer ring sit on the same angles as the pool's inner slice.
   */
  private partitionPoolBlocks(pool): { parts: PoolBlockPart[], namedMiners: number } {
    let miners = pool.miners ?? [];
    let minerBlockCount = pool.minerBlockCount;
    if (pool.slug === 'alphapool') {
      // AlphaPool runs these gateways itself, so their blocks are counted as built by the pool
      const ownMiners = miners.filter(miner => PoolRankingComponent.ALPHAPOOL_OWN_MINERS.includes(PoolRankingComponent.normalizeName(miner.name)));
      miners = miners.filter(miner => !ownMiners.includes(miner));
      if (minerBlockCount !== undefined) {
        minerBlockCount -= ownMiners.reduce((sum, miner) => sum + miner.blockCount, 0);
      }
    }
    if (!pool.blockCount) {
      return { parts: [], namedMiners: miners.length };
    }

    const shownBlocks = miners.reduce((sum, miner) => sum + miner.blockCount, 0);
    const otherMinerBlocks = Math.max(0, (minerBlockCount ?? shownBlocks) - shownBlocks);
    const poolBlocks = Math.max(0, pool.blockCount - shownBlocks - otherMinerBlocks);

    const parts: PoolBlockPart[] = [];
    if (poolBlocks > 0) {
      parts.push({ name: $localize`:@@mining.pool-own-template:Built by the pool`, blockCount: poolBlocks, kind: 'pool' });
    }
    if (otherMinerBlocks > 0) {
      parts.push({ name: $localize`:@@mining.other-miners:Other miners`, blockCount: otherMinerBlocks, kind: 'other' });
    }
    for (const miner of miners) {
      parts.push({ name: miner.name, blockCount: miner.blockCount, kind: 'miner' });
    }
    return { parts, namedMiners: miners.length };
  }

  private generateSliceBands(pool, poolColor: string, startAngle: number, endAngle: number): MinerBand[] {
    const { parts, namedMiners } = this.partitionPoolBlocks(pool);
    if (!namedMiners || !pool.blockCount || endAngle <= startAngle) {
      return [];
    }

    // innermost first, smallest to largest, so the biggest band ends up on the rim, looks much nicer
    const ordered = [...parts].sort((a, b) => a.blockCount - b.blockCount);

    const totalBlocks = ordered.reduce((sum, band) => sum + band.blockCount, 0);
    const lightest = PoolRankingComponent.BAND_LIGHTEST;
    const darkest = PoolRankingComponent.BAND_DARKEST;

    let share = 0;
    return ordered.map((band, i) => {
      const innerShare = share;
      share += band.blockCount / totalBlocks;
      return {
        name: band.name,
        blockCount: band.blockCount,
        poolName: pool.name,
        poolShare: (100 * band.blockCount / pool.blockCount).toFixed(1),
        // lightest on the rim, matching the outward climb by size
        color: this.bandColor(poolColor, darkest + (i / Math.max(ordered.length - 1, 1)) * (lightest - darkest)),
        startAngle,
        endAngle,
        innerShare,
        outerShare: share,
        value: band.blockCount,
        data: pool.slug,
      };
    });
  }

  /**
   * Restate a pool's colour at a given lightness, keeping its hue and saturation, so a band
   * still reads as belonging to that pool.
   *
   * The lightness is absolute rather than a shift, because the pool palette runs from bright
   * yellow to near-black: a fixed shift that suits one end leaves the other either washed out
   * or invisible, while a fixed target lands every band in the same readable range.
   */
  private bandColor(color: string, lightness: number): string {
    const hex = color.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const saturation = chroma === 0 ? 0 : chroma / (1 - Math.abs(max + min - 1));

    let hue = 0;
    if (chroma !== 0) {
      if (max === r) {
        hue = ((g - b) / chroma) % 6;
      } else if (max === g) {
        hue = (b - r) / chroma + 2;
      } else {
        hue = (r - g) / chroma + 4;
      }
      hue = (hue * 60 + 360) % 360;
    }

    const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = lightness - c / 2;
    const rgb = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x]
      : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];

    return '#' + rgb
      .map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, '0'))
      .join('');
  }

  prepareChartOptions(miningStats) {
    if (this.nested) {
      this.prepareNestedChartOptions(miningStats);
      return;
    }
    let ring = [0.20, 0.80]; // Desktop
    if (isMobile() && !this.widget) {
      ring = [0.15, 0.60];
    }
    const pieSize = ring.map((radius) => `${radius * 100}%`);

    const series = this.generateChartSeriesData(miningStats);

    this.chartOptions = {
      animation: false,
      color: PoolRankingComponent.SERIES_COLORS,
      tooltip: {
        trigger: 'item',
        textStyle: {
          align: 'left',
        }
      },
      series: [
        {
          zlevel: 0,
          minShowLabelAngle: 1.8,
          name: 'Mining pool',
          type: 'pie',
          radius: pieSize,
          data: series.pools,
          labelLine: {
            lineStyle: {
              width: 2,
            },
          },
          label: {
            fontSize: 14,
            formatter: (serie) => `${serie.name === 'Binance Pool' ? 'Binance\nPool' : serie.name}`,
          },
          itemStyle: {
            borderRadius: 1,
            borderWidth: 1,
            borderColor: 'var(--bg)',
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 40,
              shadowColor: 'var(--bg)',
            },
            labelLine: {
              lineStyle: {
                width: 3,
              }
            }
          }
        },
        this.minerBandsSeries(series.bands, ring),
      ],
    };
  }

  /**
   * A sunburst: pools on the inner ring, each pool's miners on the outer ring.
   *
   * A pool's outer slices are emitted in the same order as its inner slice and add up to the
   * same block count, so both rings start at twelve o'clock and the miners stay inside their
   * pool. Names sit in the pool slices; miner names run around the outside on short lines.
   */
  private prepareNestedChartOptions(miningStats): void {
    // On a phone the square is wider than the screen, so the rings can take more of it.
    // The labels that don't fit scroll into view with the chart.
    const mobile = isMobile();
    const innerRadius = mobile ? ['12%', '46%'] : ['12%', '50%'];
    const outerRadius = mobile ? ['48%', '72%'] : ['52%', '82%'];

    const pools: object[] = [];
    const miners: object[] = [];
    let paletteIndex = 0;
    const totalBlocks = miningStats.pools.reduce((sum, pool) => sum + (pool.blockCount || 0), 0);

    miningStats.pools.forEach((pool) => {
      if (!pool.blockCount) {
        return;
      }
      const poolColor = poolsColor[pool.name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()]
        ?? PoolRankingComponent.SERIES_COLORS[paletteIndex++ % PoolRankingComponent.SERIES_COLORS.length];
      pools.push(this.poolSlice(pool, poolColor, miningStats, totalBlocks));
      miners.push(...this.minerSlices(pool, poolColor, miningStats));
    });

    const sliceStyle = {
      borderRadius: 0,
      borderWidth: 1,
      borderColor: 'var(--bg)',
    };

    this.chartOptions = {
      animation: false,
      color: PoolRankingComponent.SERIES_COLORS,
      tooltip: {
        trigger: 'item',
        textStyle: {
          align: 'left',
        }
      },
      series: [
        {
          name: 'Mining pool',
          type: 'pie',
          radius: innerRadius,
          data: pools,
          minShowLabelAngle: 2,
          labelLine: { show: false },
          label: {
            position: 'inside',
            align: 'center',
            verticalAlign: 'middle',
            fontSize: isMobile() ? 13 : 16,
            fontWeight: 600,
            color: '#fff',
            textBorderColor: 'rgba(0, 0, 0, 0.45)',
            textBorderWidth: 2,
            overflow: 'none',
          },
          itemStyle: sliceStyle,
          emphasis: {
            scale: false,
            itemStyle: {
              shadowBlur: 40,
              shadowColor: 'var(--bg)',
            },
          },
        },
        {
          name: 'DATUM miners',
          type: 'pie',
          radius: outerRadius,
          data: miners,
          minShowLabelAngle: 1.2,
          avoidLabelOverlap: true,
          labelLayout: { hideOverlap: false },
          labelLine: {
            show: true,
            length: isMobile() ? 8 : 14,
            length2: isMobile() ? 6 : 10,
            smooth: false,
            lineStyle: {
              width: 1,
            },
          },
          label: {
            position: 'outside',
            fontSize: isMobile() ? 12 : 13,
            color: 'rgba(226, 226, 234, 0.92)',
            // the canvas is wide enough for the whole name; don't cut it to the slice
            overflow: 'none',
            width: null,
          },
          itemStyle: sliceStyle,
          emphasis: {
            scale: false,
            itemStyle: {
              shadowBlur: 40,
              shadowColor: 'var(--bg)',
            },
            labelLine: {
              lineStyle: {
                width: 3,
              }
            }
          },
        },
      ],
    };
  }

  /** The inner slice for one pool, sized by its blocks so the outer ring can share the angle */
  private poolSlice(pool, poolColor: string, miningStats, totalBlocks: number): object {
    const name = this.poolNameInsideSlice(pool.name, pool.blockCount, totalBlocks);
    return {
      value: pool.blockCount,
      name: pool.name,
      itemStyle: { color: poolColor },
      data: pool.slug,
      // no label at all when the name would cross the slice border
      label: name == null ? { show: false } : {
        show: true,
        rotate: name.rotate,
        fontSize: name.fontSize,
        formatter: () => name.text,
      },
      tooltip: this.sliceTooltip(() => this.poolTooltip(pool, miningStats)),
    };
  }

  /**
   * The pool name drawn inside its wedge, or nothing when the wedge is too narrow for it.
   * Wide slices keep the name horizontal. Narrower ones turn it outward along the slice,
   * which still stays inside the wedge and fits many more pools.
   */
  private poolNameInsideSlice(name: string, blockCount: number, totalBlocks: number): { text: string, rotate: 0 | 'radial', fontSize: number } | null {
    const fontSize = isMobile() ? 13 : 16;
    const candidates = [name];
    const words = name.split(' ');
    if (words.length > 1) {
      const mid = Math.ceil(words.length / 2);
      candidates.push(`${words.slice(0, mid).join(' ')}\n${words.slice(mid).join(' ')}`);
    }
    const horizontal = candidates.find(candidate => this.poolNameFits(candidate, blockCount, totalBlocks, fontSize));
    if (horizontal) {
      return { text: horizontal, rotate: 0, fontSize };
    }
    const radialSize = Math.max(11, fontSize - 2);
    if (this.poolNameFitsRadial(name, blockCount, totalBlocks, radialSize)) {
      return { text: name, rotate: 'radial', fontSize: radialSize };
    }
    return null;
  }

  private poolNameFitsRadial(name: string, blockCount: number, totalBlocks: number, fontSize: number): boolean {
    if (!blockCount || !totalBlocks) {
      return false;
    }
    const { innerR, outerR } = this.innerRingRadii();
    const textWidth = this.measureLabel(name, fontSize);
    const thickness = outerR - innerR;
    if (textWidth > thickness * 0.9) {
      return false;
    }
    const textInnerRadius = (innerR + outerR) / 2 - textWidth / 2;
    const angle = 2 * Math.PI * blockCount / totalBlocks;
    const chord = 2 * textInnerRadius * Math.sin(angle / 2);
    return fontSize * 1.2 < chord;
  }

  /** True when every line of the label is narrower than the wedge at the top of the text */
  private poolNameFits(label: string, blockCount: number, totalBlocks: number, fontSize: number): boolean {
    if (!blockCount || !totalBlocks) {
      return false;
    }
    const lines = label.split('\n');
    const { innerR, outerR } = this.innerRingRadii();
    const thickness = outerR - innerR;
    const textHeight = lines.length * fontSize * 1.25;
    if (textHeight > thickness * 0.8) {
      return false;
    }
    // the label is centred in the ring, so its inner edge is the narrowest place it occupies
    const textInnerRadius = (innerR + outerR) / 2 - textHeight / 2;
    const angle = 2 * Math.PI * blockCount / totalBlocks;
    const chord = 2 * textInnerRadius * Math.sin(angle / 2);
    const widest = Math.max(...lines.map(line => this.measureLabel(line, fontSize)));
    return widest < chord * 0.86;
  }

  /** Pixel radii of the inner ring, matching the percentages handed to the pie */
  private innerRingRadii(): { innerR: number, outerR: number } {
    const minSide = this.nestedChartMinSide();
    const outerShare = isMobile() ? 0.46 : 0.50;
    return { innerR: 0.12 * minSide / 2, outerR: outerShare * minSide / 2 };
  }

  private nestedChartMinSide(): number {
    if (typeof window === 'undefined') {
      return 800;
    }
    if (isMobile()) {
      return Math.max(1040, window.innerHeight * 1.3);
    }
    return Math.min(window.innerWidth, Math.max(640, window.innerHeight - 155));
  }

  private measureLabel(text: string, fontSize: number): number {
    if (typeof document === 'undefined') {
      return text.length * fontSize * 0.6;
    }
    if (!this.measureCtx) {
      this.measureCtx = document.createElement('canvas').getContext('2d');
    }
    const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
    this.measureCtx.font = `600 ${fontSize}px ${family}`;
    return this.measureCtx.measureText(text).width;
  }

  /**
   * The outer slices of one pool, in that pool's colour. Named miners run largest to smallest,
   * a step lighter or darker than the pool so each one reads as its own slice. The blocks the
   * pool built itself, and the miners too small to name, are labelled with the pool.
   */
  private minerSlices(pool, poolColor: string, miningStats): object[] {
    const { parts } = this.partitionPoolBlocks(pool);
    const poolPart = parts.find(part => part.kind === 'pool');
    const otherPart = parts.find(part => part.kind === 'other');
    const named = parts
      .filter(part => part.kind === 'miner' && part.blockCount > 0)
      .sort((a, b) => b.blockCount - a.blockCount);
    const solePool = named.length === 0 && !otherPart && !!poolPart;
    const base = this.colorLightness(poolColor);

    const slices: { name: string, blockCount: number, color: string }[] = [];
    if (poolPart && poolPart.blockCount > 0) {
      slices.push({
        name: solePool ? pool.name : this.poolRingLabel(pool.name, 'pool'),
        blockCount: poolPart.blockCount,
        color: this.bandColor(poolColor, this.sunburstLightness(base, solePool ? 0.08 : 0)),
      });
    }
    named.forEach((part, i) => {
      const t = named.length <= 1 ? 0 : i / (named.length - 1);
      slices.push({
        name: part.name,
        blockCount: part.blockCount,
        color: this.bandColor(poolColor, this.sunburstLightness(base, 0.16 - t * 0.28)),
      });
    });
    if (otherPart && otherPart.blockCount > 0) {
      slices.push({
        name: this.poolRingLabel(pool.name, 'others'),
        blockCount: otherPart.blockCount,
        color: this.bandColor(poolColor, this.sunburstLightness(base, -0.1)),
      });
    }

    return slices.map((slice) => ({
      value: slice.blockCount,
      name: slice.name,
      itemStyle: { color: slice.color },
      data: pool.slug,
      tooltip: this.sliceTooltip(() => (
        solePool
          ? this.poolTooltip(pool, miningStats)
          : this.minerTooltip(slice.name, slice.blockCount, pool)
      )),
    }));
  }

  /** "Lazarus (pool)" for blocks the pool built, "Lazarus (others)" for the miners left unnamed */
  private poolRingLabel(poolName: string, kind: 'pool' | 'others'): string {
    return kind === 'pool'
      ? $localize`:@@mining.sunburst-pool-own:${poolName}:INTERPOLATION: (pool)`
      : $localize`:@@mining.sunburst-pool-others:${poolName}:INTERPOLATION: (others)`;
  }

  /** Lightness of a #rrggbb colour, so miner slices can shift from the pool instead of replacing it */
  private colorLightness(color: string): number {
    const hex = color.replace('#', '');
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
  }

  /**
   * Shift a pool's lightness and keep the result in the band that still reads on the page.
   * A pool colour that is already outside that band is fanned around the middle of it, so its
   * miners still come out as different slices instead of one clamped colour.
   */
  private sunburstLightness(base: number, delta: number): number {
    const origin = base < 0.42 || base > 0.68 ? 0.55 : base;
    return Math.min(0.68, Math.max(0.42, origin + delta));
  }

  private sliceTooltip(formatter: () => string) {
    return {
      show: !isMobile() || !this.widget,
      backgroundColor: 'rgba(17, 19, 31, 1)',
      borderRadius: 4,
      shadowColor: 'rgba(0, 0, 0, 0.5)',
      textStyle: {
        color: 'var(--tooltip-grey)',
      },
      borderColor: '#000',
      formatter,
    };
  }

  private poolTooltip(pool, miningStats): string {
    const i = pool.blockCount.toString();
    if (['24h', '3d', '1w'].includes(this.miningWindowPreference)) {
      let hashrate = pool.lastEstimatedHashrate;
      if ('3d' === this.miningWindowPreference) { hashrate = pool.lastEstimatedHashrate3d; }
      if ('1w' === this.miningWindowPreference) { hashrate = pool.lastEstimatedHashrate1w; }
      return `<b style="color: white">${echarts.format.encodeHTML(pool.name)} (${pool.share}%)</b><br>` +
        hashrate.toFixed(2) + ' ' + miningStats.miningUnits.hashrateUnit +
        `<br>` + $localize`${ i }:INTERPOLATION: blocks`;
    }
    return `<b style="color: white">${echarts.format.encodeHTML(pool.name)} (${pool.share}%)</b><br>` +
      $localize`${ i }:INTERPOLATION: blocks`;
  }

  private minerTooltip(name: string, blockCount: number, pool): string {
    const i = blockCount.toString();
    const share = (100 * blockCount / pool.blockCount).toFixed(1);
    return `<b style="color: white">${echarts.format.encodeHTML(name)}</b><br>` +
      `${echarts.format.encodeHTML(pool.name)} · ${share}%<br>` +
      $localize`${ i }:INTERPOLATION: blocks`;
  }

  /**
   * The miner bands, drawn over the slices they divide.
   *
   * A pie serie cannot do this: its slices are laid out one after another around the circle,
   * whereas these sit several deep in the same wedge, each with its own radii. So they are
   * drawn as sectors of their own, placed the way the pie places its slices — centred, sized
   * against the shorter side of the chart, and measured clockwise from twelve o'clock — and the
   * geometry is worked out at render time so it survives a resize.
   */
  private minerBandsSeries(bands: MinerBand[], ring: number[]): object {
    return {
      type: 'custom',
      name: 'DATUM miners',
      coordinateSystem: 'none',
      // above the slices, which the bands replace the fill of wherever they are drawn
      z: 3,
      silent: false,
      data: bands,
      renderItem: (params, api) => {
        const band = bands[params.dataIndex];
        if (!band) {
          return null;
        }

        const width = api.getWidth();
        const height = api.getHeight();
        const unit = Math.min(width, height) / 2;
        const hole = ring[0] * unit;
        const rim = ring[1] * unit;
        // a sector's area grows with the square of its radius, so the radius enclosing a given
        // share of the wedge's area is found on the squares
        const radiusAt = (share: number): number => Math.sqrt(hole * hole + share * (rim * rim - hole * hole));

        return {
          type: 'sector',
          shape: {
            cx: width / 2,
            cy: height / 2,
            r0: radiusAt(band.innerShare),
            r: radiusAt(band.outerShare),
            // canvas angles run from three o'clock and increase clockwise on screen, which is
            // where the pie's own twelve o'clock start and clockwise layout land
            startAngle: -Math.PI / 2 + 2 * Math.PI * band.startAngle,
            endAngle: -Math.PI / 2 + 2 * Math.PI * band.endAngle,
            clockwise: true,
          },
          style: {
            fill: band.color,
            stroke: 'var(--bg)',
            lineWidth: 1,
          },
        };
      },
      tooltip: {
        show: true,
        backgroundColor: 'rgba(17, 19, 31, 1)',
        borderRadius: 4,
        shadowColor: 'rgba(0, 0, 0, 0.5)',
        textStyle: {
          color: 'var(--tooltip-grey)',
        },
        borderColor: '#000',
        formatter: (params) => {
          const band = bands[params.dataIndex];
          const i = band.blockCount.toString();
          return `<b style="color: white">${band.name}</b><br>` +
            `${band.poolName} · ${band.poolShare}%<br>` +
            $localize`${ i }:INTERPOLATION: blocks`;
        }
      },
    };
  }

  onChartInit(ec) {
    if (this.chartInstance !== undefined) {
      return;
    }

    this.chartInstance = ec;
    this.centerNestedChart();
    this.chartInstance.on('click', (e) => {
      if (!e.data || e.data.data === 9999) { // "Other", or a click that hit no slice
        return;
      }
      this.zone.run(() => {
        const url = new RelativeUrlPipe(this.stateService).transform(`/mining/pool/${e.data.data}`);
        this.router.navigate([url]);
      });
    });
  }

  /** Keep the middle of an oversized sunburst on screen; the sides scroll into view */
  @HostListener('window:resize')
  centerNestedChart(): void {
    if (!this.nested || !this.chartInstance) {
      return;
    }
    const frame = this.chartInstance.getDom()?.parentElement;
    if (!frame) {
      return;
    }
    requestAnimationFrame(() => {
      frame.scrollLeft = Math.max(0, (frame.scrollWidth - frame.clientWidth) / 2);
    });
  }

  /**
   * Default mining stats if something goes wrong
   */
  getEmptyMiningStat(): MiningStats {
    return {
      lastEstimatedHashrate: 0,
      lastEstimatedHashrate3d: 0,
      lastEstimatedHashrate1w: 0,
      blockCount: 0,
      totalEmptyBlock: 0,
      totalEmptyBlockRatio: '',
      pools: [],
      totalBlockCount: 0,
      miningUnits: {
        hashrateDivider: 1,
        hashrateUnit: '',
      },
    };
  }

  onSaveChart() {
    const now = new Date();
    this.chartOptions.backgroundColor = 'var(--active-bg)';
    this.chartInstance.setOption(this.chartOptions);
    download(this.chartInstance.getDataURL({
      pixelRatio: 2,
      excludeComponents: ['dataZoom'],
    }), `${this.nested ? 'pools-miners' : 'pools-ranking'}-${this.timespan}-${Math.round(now.getTime() / 1000)}.svg`);
    this.chartOptions.backgroundColor = 'none';
    this.chartInstance.setOption(this.chartOptions);
  }

  isEllipsisActive(e) {
    return (e.offsetWidth < e.scrollWidth);
  }

  /** Miner tags lose their punctuation in the coinbase, so names are compared on letters and digits only */
  private static normalizeName(name: string): string {
    return (name ?? '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  }
}

