import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as echarts from 'echarts/core';
import { BarChart, FunnelChart, LineChart, PieChart } from 'echarts/charts';
import { DataZoomComponent, GraphicComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsCoreOption, EChartsType } from 'echarts/core';

echarts.use([BarChart, FunnelChart, LineChart, PieChart, GridComponent, TooltipComponent, LegendComponent, TitleComponent, DataZoomComponent, GraphicComponent, CanvasRenderer]);

@Component({
  selector: 'cb-admin-chart',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section class="admin-chart-card" [class.admin-chart-card-wide]="wide">
      <header class="admin-chart-head">
        <div>
          <h2>{{ title }}</h2>
          @if (description) {
            <p>{{ description }}</p>
          }
        </div>
        @if (metric) {
          <strong>{{ metric }}</strong>
        }
      </header>
      @if (empty) {
        <div class="admin-chart-empty">暂无可展示数据</div>
      } @else {
        <div #chart class="admin-chart-canvas" [style.min-height.px]="height"></div>
      }
    </section>
  `,
})
export class AdminChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() title = '';
  @Input() description = '';
  @Input() metric = '';
  @Input() option: EChartsCoreOption | null = null;
  @Input() empty = false;
  @Input() height = 286;
  @Input() wide = false;
  @ViewChild('chart') private chartRef?: ElementRef<HTMLDivElement>;

  private chart?: EChartsType;
  private readonly resize = () => this.chart?.resize();

  ngAfterViewInit() {
    this.render();
    window.addEventListener('resize', this.resize);
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['option'] || changes['empty']) {
      queueMicrotask(() => this.render());
    }
  }

  ngOnDestroy() {
    window.removeEventListener('resize', this.resize);
    this.chart?.dispose();
  }

  private render() {
    const element = this.chartRef?.nativeElement;
    if (!element || this.empty || !this.option) {
      this.chart?.dispose();
      this.chart = undefined;
      return;
    }
    this.chart ||= echarts.init(element, undefined, { renderer: 'canvas' });
    this.chart.setOption(this.option, true);
    this.chart.resize();
  }
}
