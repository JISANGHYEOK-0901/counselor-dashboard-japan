import React, { useState } from 'react';
import { BookOpen, Upload, Search, BarChart2, MessageCircle, FileText, ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';

const Section = ({ title, icon: Icon, children, isOpen, onToggle }) => (
  <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden mb-4 bg-white dark:bg-gray-800 shadow-sm transition-all">
    <button 
      onClick={onToggle}
      className="w-full flex items-center justify-between p-5 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-left"
    >
      <div className="flex items-center gap-3">
        <div className="p-2 bg-indigo-100 dark:bg-indigo-900/50 rounded-lg text-indigo-600 dark:text-indigo-400">
          <Icon size={20} />
        </div>
        <h3 className="font-bold text-lg text-gray-800 dark:text-gray-100">{title}</h3>
      </div>
      {isOpen ? <ChevronUp className="text-gray-400" /> : <ChevronDown className="text-gray-400" />}
    </button>
    
    {isOpen && (
      <div className="p-6 border-t border-gray-100 dark:border-gray-700 text-gray-600 dark:text-gray-300 space-y-4 text-sm leading-relaxed">
        {children}
      </div>
    )}
  </div>
);

const UsageGuide = ({ lang = 'ko' }) => {
  const [openSection, setOpenSection] = useState(0);
  const toggle = (idx) => setOpenSection(openSection === idx ? -1 : idx);

  // 다국어 텍스트
  const T = {
      ko: {
          title: '사용 설명서', subtitle: '상담사 통합 관리 시스템의 주요 기능을 안내해 드립니다.',
          uploadTitle: '1. 데이터 업로드 및 호환성',
          uploadDesc: '엑셀 파일을 드래그하거나 클릭하여 업로드하세요. 한국어 버전과 일본어 버전(구분/카테고리/단계) 형식을 모두 지원합니다.',
          filterTitle: '2. 대시보드 필터링 및 검색',
          filterDesc: '상단의 카테고리/단계 카드를 클릭하여 필터링하거나, 이름으로 검색할 수 있습니다.',
          issueTitle: '3. 이슈 코드 관리',
          issueA: 'A (접속시간)', issueB: 'B (매출)', issueC: 'C (부재중)', issueD: 'D (후기)',
          reportTitle: '4. 성과 보고서',
          reportDesc: '6개월치 데이터를 업로드하여 성과를 분석하고 엑셀로 다운로드합니다.',
          etcTitle: '5. 기타 기능',
          etcDesc: '다크모드, 데이터 초기화, 언어 변경(KR/JP) 기능을 지원합니다.'
      },
      jp: {
          title: '使用説明書', subtitle: '統合管理システムの主な機能をご案内します。',
          uploadTitle: '1. データアップロードと互換性',
          uploadDesc: 'Excelファイルをドラッグまたはクリックしてアップロードしてください。韓国語版と日本語版（区分/カテゴリー/段階）の両方に対応しています。',
          filterTitle: '2. ダッシュボードフィルタリングと検索',
          filterDesc: '上部のカテゴリー/ランクカードをクリックしてフィルタリングしたり、名前で検索できます。',
          issueTitle: '3. イシューコード管理',
          issueA: 'A (接続時間)', issueB: 'B (売上)', issueC: 'C (不在)', issueD: 'D (レビュー)',
          reportTitle: '4. 成果報告書',
          reportDesc: '6ヶ月分のデータをアップロードして成果を分析し、Excelでダウンロードできます。',
          etcTitle: '5. その他機能',
          etcDesc: 'ダークモード、データ初期化、言語変更(KR/JP)機能をサポートします。'
      }
  };

  const t = T[lang] || T.ko;

  return (
    <div className="max-w-5xl mx-auto animate-fade-in-up">
      <div className="mb-8 text-center">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-2 flex items-center justify-center gap-2">
          <BookOpen className="text-indigo-600 dark:text-indigo-400"/> {t.title}
        </h2>
        <p className="text-gray-500 dark:text-gray-400">{t.subtitle}</p>
      </div>

      <Section title={t.uploadTitle} icon={Upload} isOpen={openSection === 0} onToggle={() => toggle(0)}>
        <p>{t.uploadDesc}</p>
      </Section>

      <Section title={t.filterTitle} icon={Search} isOpen={openSection === 1} onToggle={() => toggle(1)}>
        <p>{t.filterDesc}</p>
      </Section>

      <Section title={t.issueTitle} icon={MessageCircle} isOpen={openSection === 2} onToggle={() => toggle(2)}>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
          <li className="bg-red-50 dark:bg-red-900/20 p-3 rounded border border-red-100 dark:border-red-800">
            <strong className="text-red-600 dark:text-red-400">{t.issueA}</strong>
          </li>
          <li className="bg-red-50 dark:bg-red-900/20 p-3 rounded border border-red-100 dark:border-red-800">
            <strong className="text-red-600 dark:text-red-400">{t.issueB}</strong>
          </li>
          <li className="bg-red-50 dark:bg-red-900/20 p-3 rounded border border-red-100 dark:border-red-800">
            <strong className="text-red-600 dark:text-red-400">{t.issueC}</strong>
          </li>
          <li className="bg-red-50 dark:bg-red-900/20 p-3 rounded border border-red-100 dark:border-red-800">
            <strong className="text-red-600 dark:text-red-400">{t.issueD}</strong>
          </li>
        </ul>
      </Section>

      <Section title={t.reportTitle} icon={FileText} isOpen={openSection === 3} onToggle={() => toggle(3)}>
        <p>{t.reportDesc}</p>
      </Section>

      <Section title={t.etcTitle} icon={HelpCircle} isOpen={openSection === 4} onToggle={() => toggle(4)}>
        <p>{t.etcDesc}</p>
      </Section>
    </div>
  );
};

export default UsageGuide;