import { CERTIFICATIONS, usePreferences, type CertificationCode } from '@/app/preferences';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function CertificationSwitcher() {
  const certification = usePreferences((state) => state.certification);
  const setCertification = usePreferences((state) => state.setCertification);
  return (
    <Select
      value={certification}
      onValueChange={(value) => setCertification(value as CertificationCode)}
    >
      <SelectTrigger aria-label="学習する資格" className="tnum font-mono font-semibold">
        <SelectValue>{certification}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {CERTIFICATIONS.map((item) => (
          <SelectItem
            key={item.code}
            value={item.code}
            description={item.name}
            className="font-mono"
          >
            {item.code}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
