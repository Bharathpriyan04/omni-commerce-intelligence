import React from "react";
import { BookOpen, Database, Layers, ShieldAlert } from "lucide-react";

export const AboutProjectPage: React.FC = () => {
  return (
    <div className="space-y-6 max-w-5xl">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2.5 mb-2">
          <Layers className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-900">OMNI-COMMERCE INTELLIGENCE</h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          An AI-Powered E-Commerce Business Analytics, Customer Behaviour, and Sales Intelligence Platform built on the
          authentic Olist Brazilian E-Commerce Public Dataset (2016–2018), backed by a normalized PostgreSQL warehouse,
          FastAPI REST services, and Scikit-learn machine learning pipelines.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <Database className="h-4 w-4 text-blue-600" />
            <span>Technology Stack</span>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
            <li><strong>Frontend:</strong> React 18, TypeScript, Vite, Tailwind CSS, Recharts, Axios, Lucide Icons</li>
            <li><strong>Backend:</strong> Python FastAPI, Pydantic v2, SQLAlchemy 2, Alembic</li>
            <li><strong>Database:</strong> PostgreSQL 19 (12 normalized tables with FK & index integrity)</li>
            <li><strong>Machine Learning:</strong> Scikit-learn (K-Means RFM, Random Forest Forecasting, Balanced Logistic Regression), Pandas, NumPy, Joblib</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <BookOpen className="h-4 w-4 text-emerald-600" />
            <span>Analytical Business Rules</span>
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
            <li><strong>Completed Sales:</strong> Only <code>order_status = &apos;delivered&apos;</code> orders count toward recognized revenue; canceled &amp; unavailable orders are excluded.</li>
            <li><strong>No Double Counting:</strong> Order payments are aggregated per <code>order_id</code> prior to joins with multi-item orders.</li>
            <li><strong>Time-Series Integrity:</strong> Sales forecasting uses strictly chronological splits and <code>shift(1)</code> causal lag features.</li>
          </ul>
        </section>
      </div>

      <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 text-xs text-amber-950 space-y-2">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <ShieldAlert className="h-4 w-4 text-amber-700" />
          <span>Dataset Scope &amp; Limitations</span>
        </div>
        <ul className="space-y-1 list-disc pl-4 leading-relaxed">
          <li>The Olist dataset is historical Brazilian e-commerce data (September 2016 – October 2018), not live streaming transactions.</li>
          <li>Cost of goods sold (COGS) and marketing spend are unavailable; monetary totals represent gross revenue, not net profit.</li>
          <li>Customer inactivity prediction models a historical repeat-purchase inactivity proxy under natural ~98.9% single-period inactivity—never verified subscription churn.</li>
        </ul>
      </section>
    </div>
  );
};
