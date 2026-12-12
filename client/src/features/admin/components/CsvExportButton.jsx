import { useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../../components/ui/Button.jsx';
import { adminApi } from '../adminApi.js';

export function CsvExportButton({
  dataset,
  label = 'Export CSV',
  params = {},
  variant = 'outline',
  size = 'sm',
}) {
  const [downloading, setDownloading] = useState(false);

  async function handleExport() {
    setDownloading(true);
    try {
      const { filename } = await adminApi.downloadCsvExport(dataset, params);
      toast.success(`Downloaded ${filename}`);
    } catch (error) {
      toast.error(error?.message || 'Unable to generate CSV export.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Button type="button" variant={variant} size={size} isLoading={downloading} onClick={handleExport}>
      <Download className="h-4 w-4" aria-hidden="true" />
      {label}
    </Button>
  );
}
