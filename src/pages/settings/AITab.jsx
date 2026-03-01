import { AlertCircle, Check, Key } from 'lucide-react';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';

export default function AITab({
  openaiApiKey,
  localApiKey,
  setLocalApiKey,
  handleSaveApiKey,
  saveStatus,
}) {
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center">
            <Key size={24} className="text-white" />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold mb-1">OpenAI API Key</h3>
            <p className="text-sm text-slate-400 mb-4">
              Required for AI features like predictions, insights, and chatbot
            </p>
            <div className="flex gap-3">
              <Input
                type="password"
                value={localApiKey}
                onChange={(e) => setLocalApiKey(e.target.value)}
                placeholder="sk-..."
                className="flex-1"
              />
              <Button onClick={handleSaveApiKey}>
                {saveStatus === 'api' ? <Check size={18} /> : 'Save'}
              </Button>
            </div>
            {!openaiApiKey && (
              <p className="text-xs text-amber-400 mt-2 flex items-center gap-1">
                <AlertCircle size={14} />
                AI features won't work without an API key
              </p>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

