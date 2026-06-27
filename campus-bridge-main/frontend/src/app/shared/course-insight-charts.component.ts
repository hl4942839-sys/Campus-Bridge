import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import * as echarts from 'echarts/core';
import { RadarChart } from 'echarts/charts';
import { CustomChart } from 'echarts/charts';
import { GraphicComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption, EChartsType } from 'echarts/core';
import wordCloudCustomSeriesInstaller from '@echarts-x/custom-word-cloud';
import { CourseReview, CourseReviewDimensions } from '../models';

echarts.use([RadarChart, CustomChart, TooltipComponent, GraphicComponent, CanvasRenderer]);
echarts.use(wordCloudCustomSeriesInstaller);

type DimensionKey = keyof CourseReviewDimensions;
type WordCloudDatum = {
  value: [string, number];
  itemStyle: { color: string };
};

interface DimensionMeta {
  key: DimensionKey;
  label: string;
}

@Component({
  selector: 'cb-course-insight-charts',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="course-insight-panel" aria-label="课程评价洞察">
      <article class="course-insight-card course-radar-card">
        <header>
          <div>
            <h2>六维口碑</h2>
            <p>{{ activeDimension ? activeDimension.label + ' 已聚焦' : '悬停查看六维评分' }}</p>
          </div>
        </header>
        <div #radarChart class="course-chart-canvas course-radar-canvas"></div>
      </article>
      <article class="course-insight-card course-word-card">
        <header>
          <div>
            <h2>评价词云</h2>
            <p>{{ activeWord || (wordCloudForming ? '正在生成关键词云' : '词频越高字号越大') }}</p>
          </div>
        </header>
        <div #wordChart class="course-chart-canvas course-word-canvas"></div>
      </article>
    </section>
  `,
})
export class CourseInsightChartsComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) dimensions!: CourseReviewDimensions;
  @Input() reviews: CourseReview[] = [];

  @ViewChild('radarChart') private radarRef?: ElementRef<HTMLDivElement>;
  @ViewChild('wordChart') private wordRef?: ElementRef<HTMLDivElement>;

  readonly dimensionFields: DimensionMeta[] = [
    { key: 'interaction', label: '课堂互动' },
    { key: 'homework', label: '作业压力' },
    { key: 'recommendation', label: '推荐指数' },
    { key: 'clarity', label: '内容清晰' },
    { key: 'practice', label: '实践含量' },
    { key: 'grading', label: '给分透明' },
  ];

  activeDimension: DimensionMeta | null = null;
  activeWord = '';
  wordCloudForming = false;
  private radarChart?: EChartsType;
  private wordChart?: EChartsType;
  private wordFormationTimer?: number;
  private wordSignature = '';
  private hasWordCloudFormed = false;
  private readonly resize = () => {
    this.radarChart?.resize();
    this.wordChart?.resize();
    window.setTimeout(() => {
      this.renderRadar();
    }, 0);
  };

  ngAfterViewInit() {
    this.render();
    window.addEventListener('resize', this.resize);
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['dimensions'] || changes['reviews']) {
      queueMicrotask(() => this.render());
    }
  }

  ngOnDestroy() {
    window.removeEventListener('resize', this.resize);
    this.stopTimers();
    this.radarChart?.dispose();
    this.wordChart?.dispose();
  }

  private render() {
    this.renderRadar();
    this.renderWordCloud();
    this.installInteractions();
  }

  private renderRadar() {
    const element = this.radarRef?.nativeElement;
    if (!element) return;
    this.radarChart ||= echarts.init(element, undefined, { renderer: 'canvas' });
    const values = this.dimensionFields.map((item) => Number(this.dimensions?.[item.key]) || 0);
    const option: EChartsCoreOption = {
      animation: true,
      animationDuration: 900,
      animationDurationUpdate: 700,
      animationEasing: 'cubicOut',
      tooltip: {
        trigger: 'item',
        formatter: () => this.dimensionFields.map((item, index) => `${item.label}: ${values[index].toFixed(1)}/5`).join('<br>'),
      },
      radar: {
        radius: '72%',
        center: ['50%', '51%'],
        splitNumber: 5,
        axisName: {
          color: '#1f3434',
          fontWeight: 850,
          fontSize: 13,
          lineHeight: 18,
        },
        axisLine: { lineStyle: { color: 'rgba(31, 111, 120, 0.28)', width: 1.2 } },
        splitLine: { lineStyle: { color: ['rgba(31, 111, 120, 0.14)', 'rgba(31, 111, 120, 0.24)'], width: 1.2 } },
        splitArea: {
          areaStyle: {
            color: ['rgba(31, 111, 120, 0.035)', 'rgba(31, 111, 120, 0.075)'],
          },
        },
        indicator: this.dimensionFields.map((item) => ({ name: item.label, max: 5 })),
      },
      series: [
        {
          type: 'radar',
          data: [
            {
              value: values,
              name: '课程口碑',
              symbol: 'circle',
              symbolSize: 9,
              lineStyle: { width: 4, color: '#176f75', shadowBlur: 10, shadowColor: 'rgba(23, 111, 117, 0.16)' },
              areaStyle: { color: 'rgba(31, 111, 120, 0.2)' },
              itemStyle: { color: '#d99a1f', borderColor: '#fffdf6', borderWidth: 2.4 },
              emphasis: {
                lineStyle: { width: 5 },
                areaStyle: { color: 'rgba(31, 111, 120, 0.32)' },
              },
            },
          ],
        },
      ],
      graphic: { elements: this.radarHotspots() },
    };
    this.radarChart.setOption(option, true);
    this.radarChart.resize();
  }

  private radarHotspots() {
    const centerX = 50;
    const centerY = 51;
    const radius = 43;
    return this.dimensionFields.map((item, index) => {
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / this.dimensionFields.length;
      return {
        type: 'circle',
        left: `${centerX + Math.cos(angle) * radius}%`,
        top: `${centerY + Math.sin(angle) * radius}%`,
        shape: { r: 24 },
        style: {
          fill: 'rgba(31, 111, 120, 0.001)',
        },
        cursor: 'pointer',
        onclick: () => {
          this.activeDimension = this.activeDimension?.key === item.key ? null : item;
          this.scheduleRadarRender();
        },
        onmouseover: () => {
          this.activeDimension = item;
          this.scheduleRadarRender();
        },
      };
    });
  }

  private renderWordCloud() {
    const element = this.wordRef?.nativeElement;
    if (!element) return;
    this.wordChart ||= echarts.init(element, undefined, { renderer: 'canvas' });
    const data = this.wordData();
    const coloredData = this.coloredWordData(data);
    const signature = this.wordDataSignature(data, element);
    if (this.hasWordCloudFormed && signature === this.wordSignature) return;
    const shouldAnimate = signature !== this.wordSignature || !this.hasWordCloudFormed;
    this.wordSignature = signature;
    window.setTimeout(() => {
      this.wordCloudForming = shouldAnimate;
    }, 0);
    const option: EChartsCoreOption = {
      animation: shouldAnimate,
      animationThreshold: 2000,
      animationDuration: 1050,
      animationDelay: (index: number) => Math.min(920, index * 18),
      animationEasing: 'cubicOut',
      animationDurationUpdate: 0,
      animationDelayUpdate: 0,
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(14, 30, 31, 0.92)',
        borderWidth: 0,
        textStyle: { color: '#fffaf0', fontWeight: 700 },
        formatter: (params: unknown) => {
          const item = params as { data?: WordCloudDatum };
          const value = item.data?.value;
          return `${value?.[0] || ''}<br>热度 ${value?.[1] || 0}`;
        },
      },
      graphic: {
        elements: [],
      },
      series: [
        {
          type: 'custom',
          coordinateSystem: 'none',
          renderItem: 'wordCloud',
          data: coloredData,
          itemPayload: {
            left: '1%',
            top: '0%',
            right: '1%',
            bottom: '0%',
            gridSize: 5,
            sizeRange: this.wordSizeRange(element),
            rotationRange: [-48, 48],
            rotationStep: 12,
            maskImage: this.wordMaskCanvas(element),
            keepAspect: false,
            shrinkToFit: true,
            drawOutOfBound: false,
          },
          encode: { itemName: 0, value: 1 },
          textStyle: {
            fontFamily: '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif',
            fontWeight: 900,
          },
          emphasis: {
            focus: 'self',
            textStyle: {
              shadowBlur: 14,
              shadowColor: 'rgba(23, 111, 117, 0.34)',
            },
          },
        },
      ],
    };
    this.wordChart.setOption(option, true);
    this.wordChart.resize();
    if (this.wordFormationTimer) window.clearTimeout(this.wordFormationTimer);
    this.wordFormationTimer = window.setTimeout(() => {
      this.wordCloudForming = false;
      this.hasWordCloudFormed = true;
      this.wordFormationTimer = undefined;
    }, shouldAnimate ? 2300 : 0);
  }

  private installInteractions() {
    this.radarChart?.off('mouseover');
    this.radarChart?.off('mouseout');
    this.wordChart?.off('click');
    this.wordChart?.off('mouseover');
    this.wordChart?.on('click', (params) => {
      const data = params.data as WordCloudDatum | undefined;
      this.activeWord = data?.value?.[0] || '';
    });
    this.wordChart?.on('mouseover', (params) => {
      const data = params.data as WordCloudDatum | undefined;
      if (data?.value?.[0]) this.activeWord = data.value[0];
    });
  }

  private stopTimers() {
    if (this.wordFormationTimer) window.clearTimeout(this.wordFormationTimer);
    this.wordFormationTimer = undefined;
  }

  private scheduleRadarRender() {
    window.setTimeout(() => {
      this.renderRadar();
    }, 0);
  }

  private wordData(): [string, number][] {
    const base: Record<string, number> = {
      老师负责: 48,
      课堂互动: Math.round((this.dimensions?.interaction || 0) * 18 + 20),
      作业压力: Math.round((this.dimensions?.homework || 0) * 18 + 12),
      推荐指数: Math.round((this.dimensions?.recommendation || 0) * 18 + 20),
      内容清晰: Math.round((this.dimensions?.clarity || 0) * 18 + 20),
      实践项目: Math.round((this.dimensions?.practice || 0) * 18 + 18),
      给分透明: Math.round((this.dimensions?.grading || 0) * 18 + 18),
    };
    for (const [word, value] of this.courseVocabulary()) {
      base[word] = (base[word] || 0) + value;
    }
    const semanticPhrases = this.reviewKeywordLexicon();
    for (const review of this.reviews || []) {
      const text = review.content || '';
      for (const phrase of semanticPhrases) {
        const hits = this.countOccurrences(text, phrase);
        if (!hits) continue;
        base[phrase] = (base[phrase] || 0) + hits * Math.min(16, Math.max(6, phrase.length * 2));
      }
      const techTokens = text.match(/[a-zA-Z][a-zA-Z0-9+#-]{1,}/g) || [];
      for (const token of techTokens) {
        base[token] = (base[token] || 0) + Math.min(8, Math.max(3, token.length));
      }
    }
    const boost = this.dimensionBoostWords();
    if (this.activeDimension) {
      for (const word of boost[this.activeDimension.key] || []) {
        base[word] = (base[word] || 0) + 0;
      }
    }
    return Object.entries(base)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 118)
      .map(([word, value]) => [word, Math.max(8, value)]);
  }

  private coloredWordData(data: [string, number][]): WordCloudDatum[] {
    const palette = [
      '#176f75',
      '#1b62a4',
      '#d94747',
      '#d58a16',
      '#7b46b3',
      '#238a57',
      '#3346a3',
      '#c34884',
      '#5f7f24',
      '#b85a24',
      '#148c9a',
      '#8b3fb6',
      '#bd3e63',
      '#2a7dca',
    ];
    return data.map(([word, value], index) => ({
      value: [word, value],
      itemStyle: { color: palette[(index * 5 + word.length * 3) % palette.length] },
    }));
  }

  private wordSizeRange(element: HTMLDivElement): [number, number] {
    const width = Math.max(element.clientWidth, 360);
    const height = Math.max(element.clientHeight, 220);
    const scale = Math.min(1, Math.max(0.78, width / 620));
    const maxByHeight = Math.round(height * 0.18);
    return [Math.round(10 * scale), Math.min(Math.round(58 * scale), maxByHeight)];
  }

  private wordMaskCanvas(element: HTMLDivElement) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(360, Math.round(element.clientWidth * 1.4));
    canvas.height = Math.max(220, Math.round(element.clientHeight * 1.4));
    const context = canvas.getContext('2d');
    if (!context) return canvas;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#000';
    const paddingX = Math.round(canvas.width * 0.035);
    const paddingY = Math.round(canvas.height * 0.045);
    context.fillRect(paddingX, paddingY, canvas.width - paddingX * 2, canvas.height - paddingY * 2);
    return canvas;
  }

  private wordDataSignature(data: [string, number][], element: HTMLDivElement) {
    const width = Math.round(element.clientWidth);
    const height = Math.round(element.clientHeight);
    return `${width}x${height}|${data.map(([word, value]) => `${word}:${value}`).join('|')}`;
  }

  private countOccurrences(text: string, phrase: string) {
    let count = 0;
    let index = text.indexOf(phrase);
    while (index !== -1) {
      count += 1;
      index = text.indexOf(phrase, index + phrase.length);
    }
    return count;
  }

  private reviewKeywordLexicon() {
    const phrases = [
      ...this.courseVocabulary().map(([word]) => word),
      '轻松拿分',
      '不太推荐',
      '认真学',
      '收获不少',
      '作业量可以接受',
      '平时分不要忽略',
      '考试范围比较明确',
      '适合认真跟课',
      '小组任务需要沟通',
      '内容有一定挑战',
      '课堂节奏基本稳定',
      '老师答疑比较及时',
      '授课认真',
      '课后答疑',
      '资料很完整',
      '考试范围',
      '实验和理论结合',
      '课堂互动比想象多',
      '期末压力',
      '作业量中等',
      '讲解清楚',
      '课堂案例',
      '前沿内容',
      '后面会很痛苦',
      '老师会点名',
      '给分比较稳',
      '适合跨专业',
      '代码实践',
      '阅读材料',
      '小组展示',
      '团队协作',
      '沟通成本',
      '学习曲线',
      '推荐指数',
      '内容清晰',
      '给分透明',
      '课堂互动',
      '作业压力',
      '实践项目',
    ];
    return Array.from(new Set(phrases)).sort((a, b) => b.length - a.length);
  }

  private courseVocabulary(): [string, number][] {
    return [
      ['选课建议', 26],
      ['课堂体验', 25],
      ['学习收获', 24],
      ['项目实践', 24],
      ['平时分', 23],
      ['答疑及时', 22],
      ['案例丰富', 22],
      ['知识点', 21],
      ['讲解清楚', 21],
      ['节奏适中', 20],
      ['资料完整', 20],
      ['评分公平', 20],
      ['考试重点', 19],
      ['实验报告', 19],
      ['小组展示', 18],
      ['课堂讨论', 18],
      ['任务量', 18],
      ['期末复习', 17],
      ['课程资料', 17],
      ['考核方式', 17],
      ['难度适中', 16],
      ['前沿内容', 16],
      ['动手机会', 16],
      ['案例分析', 16],
      ['反馈认真', 15],
      ['作业讲评', 15],
      ['课后答疑', 15],
      ['课堂氛围', 15],
      ['学到东西', 15],
      ['推荐选修', 14],
      ['节奏偏快', 14],
      ['资料清晰', 14],
      ['实验充实', 14],
      ['展示机会', 13],
      ['团队协作', 13],
      ['评分标准', 13],
      ['期末压力', 13],
      ['签到频率', 12],
      ['课堂提问', 12],
      ['代码实践', 12],
      ['阅读材料', 12],
      ['复习友好', 12],
      ['课堂案例', 11],
      ['作业反馈', 11],
      ['知识体系', 11],
      ['学习曲线', 11],
      ['讨论充分', 10],
      ['内容扎实', 10],
      ['评价真实', 10],
      ['过程考核', 10],
    ];
  }

  private dimensionBoostWords(): Record<DimensionKey, string[]> {
    return {
      interaction: ['课堂互动', '提问', '讨论', '氛围', '课堂讨论', '课堂提问', '答疑及时'],
      homework: ['作业压力', '任务量', '实验报告', 'DDL', '期末压力', '作业讲评', '作业反馈'],
      recommendation: ['推荐指数', '值得选', '体验好', '收获', '选课建议', '推荐选修', '学习收获'],
      clarity: ['内容清晰', '讲解清楚', '重点明确', '节奏', '知识点', '资料清晰', '知识体系'],
      practice: ['实践项目', '动手', '实验', '项目', '项目实践', '动手机会', '代码实践'],
      grading: ['给分透明', '标准明确', '平时分', '展示', '评分公平', '评分标准', '过程考核'],
    };
  }
}
