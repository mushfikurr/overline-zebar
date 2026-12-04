import { useManageRootConfig } from '@overline-zebar/config';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldDescription,
  FieldInput,
  FieldTitle,
  FormField,
  Input,
} from '@overline-zebar/ui';
import { useState } from 'react';
import { toast } from '../toast';
import SettingsPage from '../SettingsPage';
import { Separator } from '../common/Separator';

export function ConfigManagement() {
  const { resetConfig, importConfig, exportConfig } = useManageRootConfig();
  const [confirmReset, setConfirmReset] = useState(false);

  const handleDownload = () => {
    const configJson = exportConfig();
    const blob = new Blob([configJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'overline-zebar-config.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Configuration saved', {
      description: 'Saved to your Downloads folder.',
    });
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const result = importConfig(content);
        if (result.success) {
          toast.success('Configuration imported');
        } else {
          toast.error('Failed to import configuration', {
            description: result.error.join('\n'),
            duration: Infinity,
            closeButton: true,
          });
        }
      } catch (error: unknown) {
        toast.error('Failed to read file', {
          description: error instanceof Error ? error.message : String(error),
          duration: Infinity,
          closeButton: true,
        });
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmReset = () => {
    resetConfig();
    setConfirmReset(false);
  };

  return (
    <SettingsPage
      title={'Config Management'}
      description={'Manage overline-zebar configuration.'}
    >
      <div className="pb-1">
        <FormField>
          <FieldTitle>Export Configuration</FieldTitle>
          <FieldInput>
            <Button onClick={handleDownload}>Download Config</Button>
          </FieldInput>
        </FormField>
        <Separator />
        <FormField>
          <FieldTitle>Import Configuration</FieldTitle>
          <FieldInput>
            <Input type="file" accept=".json" onChange={handleFileChange} />
          </FieldInput>
          <FieldDescription>
            Select a JSON file to import your configuration.
          </FieldDescription>
        </FormField>
        <Separator />
        <FormField>
          <FieldTitle>Reset Configuration</FieldTitle>
          <FieldInput>
            <Button onClick={() => setConfirmReset(true)}>Reset Config</Button>
          </FieldInput>
          <FieldDescription warning>
            This will reset all settings to their default values. This action is
            irreversible.
          </FieldDescription>
        </FormField>
      </div>
      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        <DialogContent showCloseButton={false} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Reset all settings?</DialogTitle>
            <DialogDescription>
              All settings go back to their default values. This cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmReset}>
              Reset settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsPage>
  );
}
