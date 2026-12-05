import React, { useState } from 'react';
import { Search, Hash, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';

export default function TagsPage() {
  const [search, setSearch] = useState('');
  const tags = [
    { name: 'AI Safety', count: 12, color: 'bg-pastel-pink-soft text-pastel-pink-ink border-pastel-pink/45' },
    { name: 'Deep Learning', count: 25, color: 'bg-pastel-mint-soft text-pastel-mint-ink border-pastel-mint/70' },
    { name: 'NLP', count: 18, color: 'bg-pastel-lavender-soft text-pastel-lavender-ink border-pastel-lavender/45' },
    { name: 'Ethics', count: 8, color: 'bg-pastel-peach-soft text-pastel-peach-ink border-pastel-peach/80' },
    { name: 'Robotics', count: 15, color: 'bg-pastel-lavender-soft text-pastel-lavender-ink border-pastel-lavender/45' },
    { name: 'Sustainability', count: 6, color: 'bg-pastel-pink-soft text-pastel-pink-ink border-pastel-pink/45' },
  ];

  const filteredTags = tags.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-pastel-pink-soft border border-pastel-pink/45 text-pastel-pink-ink text-[11px] font-semibold tracking-wide">
              <Sparkles size={11} />
              Taxonomy & Tags
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary tracking-tight">Semantic Tags</h1>
          <p className="text-xs md:text-sm text-text-secondary mt-0.5">Organize and label research papers across custom taxonomy nodes.</p>
        </div>
      </div>

      <div className="relative group max-w-md">
        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-dim group-focus-within:text-accent transition-colors" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter tags..."
          className="w-full bg-bg-elevated border border-border rounded-full py-2.5 pl-11 pr-4 text-xs md:text-sm text-text-primary placeholder:text-text-dim focus:outline-none focus:ring-2 focus:ring-pastel-pink/50 focus:border-accent transition-all shadow-2xs"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {filteredTags.map((tag, i) => (
          <motion.button
            key={tag.name}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.03 }}
            whileHover={{ y: -3 }}
            className="bb-premium-card p-5 flex flex-col items-center gap-3 text-center cursor-pointer"
          >
            <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center ${tag.color}`}>
              <Hash size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-text-primary">{tag.name}</p>
              <p className="text-[10px] text-text-dim font-mono mt-0.5">{tag.count} Sources</p>
            </div>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
