"""No Windows, macOS or Excel access. Exercise the same code shipped in the ZIP."""
import unittest
from mirror import Shift


class TestMirror(unittest.TestCase):
    def run_shift(self, *signals):
        shift = Shift(0, 0, '10:00')
        for signal in signals:
            shift.sample(*signal)
        return shift.stop('10:02')

    def test_three_pairs(self):
        signals = []
        for i in range(3):
            signals += [(10*i, 'zalo', i+1), (10*i+1, 'excel', i+1, (1 << i)-1),
                        (10*i+2, 'excel', i+1, (2 << i)-1)]
        self.assertEqual(self.run_shift(*signals),
            {'from':'10:00','to':'10:02','state':'stopped','schema':'mirror.zalo-excel/1',
             'copies':3, 'rows':3, 'matches':3})

    def test_rejects_unpaired(self):
        copy = (1, 'zalo', 1)
        for seq in [
            [copy], [(1,'excel',1,1)], [copy,(47,'excel',1,1)],
            [copy,(2,'other',1),(3,'excel',1,1)],
            [copy,(2,'excel',1,3)], [copy,(2,'excel',2,1)],
            [copy,(2,'excel',1,0)], [(599,'zalo',1),(600,'excel',1,1)]]:
            with self.subTest(seq=seq):
                self.assertEqual(self.run_shift(*seq)['matches'], 0)

    def test_undo_duplicate_and_stop(self):
        shift = Shift(0,0,'10:00')
        shift.sample(1,'zalo',1)
        shift.sample(2,'excel',1,1)
        shift.sample(3,'excel',1,0)
        shift.sample(4,'zalo',2)
        shift.sample(5,'excel',2,1)
        shift.stop('10:02')
        shift.sample(6,'zalo',3)
        shift.sample(7,'excel',3,3)
        self.assertEqual((shift.copies, shift.rows, shift.matches),(2,1,1))


if __name__ == '__main__':
    unittest.main()
